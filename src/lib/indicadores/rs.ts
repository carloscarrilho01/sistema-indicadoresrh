// Indicadores do módulo R&S (PRD — tabela de indicadores de vagas). Funções puras.
import { diasEntre } from "./turnover";

export type VagaRS = {
  id: string;
  status: string;
  data_abertura: string;
  prazo: string | null;
  data_fechamento: string | null;
  custo: number | null;
};

export type CandidatoRS = {
  vaga_id: string;
  origem: string;
  ordem_max: number;
  situacao: string;
  data_contratacao: string | null;
  colaborador_id: string | null;
};

export type EtapaRS = { id: string; nome: string; ordem: number; tipo: string };

export type ColabRetencao = { id: string; data_admissao: string; data_desligamento: string | null };

export type ResumoRS = {
  vagasAbertas: number;
  vagasForaSla: number;
  fechadasNoPeriodo: number;
  tempoMedioFechamento: number | null;
  dentroSla: number | null;
  candidatosPorVaga: number | null;
  conversao: { etapa: string; entraram: number; avancaram: number; taxa: number | null }[];
  contratadosPorOrigem: Record<string, number>;
  fonteQueMaisContrata: string | null;
  propostasFeitas: number;
  propostasAceitas: number;
  taxaAceite: number | null;
  retencao90: number | null;
  contratadosAvaliaveis90: number;
  custoPorContratacao: number | null;
  contratacoes: number;
};

const ABERTAS = new Set(["aberta", "em_andamento"]);

function somaDias(iso: string, dias: number) {
  return new Date(Date.parse(iso) + dias * 86_400_000).toISOString().slice(0, 10);
}

export function calcularRS(
  vagas: VagaRS[],
  candidatos: CandidatoRS[],
  etapas: EtapaRS[],
  colaboradores: ColabRetencao[],
  inicio: string,
  fim: string,
  hoje: string,
): ResumoRS {
  const noPeriodo = (iso: string | null) => !!iso && iso >= inicio && iso <= fim;

  const abertas = vagas.filter((v) => ABERTAS.has(v.status));
  const fechadas = vagas.filter((v) => v.status === "fechada" && noPeriodo(v.data_fechamento));
  const tempos = fechadas.map((v) => diasEntre(v.data_abertura, v.data_fechamento!));
  const comPrazo = fechadas.filter((v) => v.prazo);

  // Vagas consideradas no período: abertas no período ou ainda abertas
  const vagasPeriodo = new Set(
    vagas.filter((v) => noPeriodo(v.data_abertura) || noPeriodo(v.data_fechamento) || ABERTAS.has(v.status)).map((v) => v.id),
  );
  const cands = candidatos.filter((c) => vagasPeriodo.has(c.vaga_id));

  // Conversão por etapa: alcançou a etapa ÷ avançou além dela (exceto a etapa final)
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem);
  const conversao = ordenadas.slice(0, -1).map((e) => {
    const entraram = cands.filter((c) => c.ordem_max >= e.ordem).length;
    const avancaram = cands.filter((c) => c.ordem_max > e.ordem).length;
    return { etapa: e.nome, entraram, avancaram, taxa: entraram ? (avancaram / entraram) * 100 : null };
  });

  const contratados = candidatos.filter((c) => c.situacao === "contratado" && noPeriodo(c.data_contratacao));
  const porOrigem: Record<string, number> = {};
  contratados.forEach((c) => (porOrigem[c.origem] = (porOrigem[c.origem] ?? 0) + 1));
  const fonte = Object.entries(porOrigem).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // Proposta: quem chegou à etapa de proposta e já teve desfecho
  const ordemProposta = etapas.find((e) => e.tipo === "proposta")?.ordem;
  const propostas = ordemProposta
    ? cands.filter((c) => c.ordem_max >= ordemProposta && c.situacao !== "ativo")
    : [];
  const aceitas = propostas.filter((c) => c.situacao === "contratado").length;

  // Retenção 90 dias: contratados há 90+ dias que seguiam ativos no 90º dia
  const porId = new Map(colaboradores.map((c) => [c.id, c]));
  const avaliaveis = candidatos
    .filter((c) => c.situacao === "contratado" && c.colaborador_id && c.data_contratacao)
    .map((c) => porId.get(c.colaborador_id!))
    .filter((c): c is ColabRetencao => !!c && noPeriodo(c.data_admissao) && somaDias(c.data_admissao, 90) <= hoje);
  const retidos = avaliaveis.filter((c) => !c.data_desligamento || c.data_desligamento > somaDias(c.data_admissao, 90));

  const custoTotal = fechadas.reduce((s, v) => s + (Number(v.custo) || 0), 0);
  const contratFechadas = candidatos.filter(
    (c) => c.situacao === "contratado" && fechadas.some((v) => v.id === c.vaga_id),
  ).length;

  return {
    vagasAbertas: abertas.length,
    vagasForaSla: abertas.filter((v) => v.prazo && v.prazo < hoje).length,
    fechadasNoPeriodo: fechadas.length,
    tempoMedioFechamento: tempos.length ? tempos.reduce((s, x) => s + x, 0) / tempos.length : null,
    dentroSla: comPrazo.length
      ? (comPrazo.filter((v) => v.data_fechamento! <= v.prazo!).length / comPrazo.length) * 100
      : null,
    candidatosPorVaga: vagasPeriodo.size ? cands.length / vagasPeriodo.size : null,
    conversao,
    contratadosPorOrigem: porOrigem,
    fonteQueMaisContrata: fonte,
    propostasFeitas: propostas.length,
    propostasAceitas: aceitas,
    taxaAceite: propostas.length ? (aceitas / propostas.length) * 100 : null,
    retencao90: avaliaveis.length ? (retidos.length / avaliaveis.length) * 100 : null,
    contratadosAvaliaveis90: avaliaveis.length,
    custoPorContratacao: custoTotal > 0 && contratFechadas ? custoTotal / contratFechadas : null,
    contratacoes: contratados.length,
  };
}
