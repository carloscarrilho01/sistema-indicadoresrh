// Indicadores e datas do módulo Endomarketing (PRD). Funções puras.

export type AcaoEM = {
  id: string;
  data: string;
  categoria: string;
  status: string;
  publico_alvo: number | null;
  participantes: number | null;
  orcamento_previsto: number | null;
  orcamento_realizado: number | null;
};

export type SatisfacaoAcao = { acao_id: string; respostas: number; media: number | null };

export type ResumoEM = {
  planejadas: number;          // não canceladas e com data no período
  realizadas: number;
  execucao: number | null;     // realizadas ÷ planejadas
  adesaoMedia: number | null;  // média de participantes ÷ público-alvo
  satisfacaoMedia: number | null;
  respostasSatisfacao: number;
  previsto: number;
  realizado: number;
  orcamentoUso: number | null; // realizado ÷ previsto (ações realizadas)
  custoPorParticipante: number | null;
  porCategoria: Record<string, number>;
};

export function calcularEndomarketing(acoes: AcaoEM[], satisf: SatisfacaoAcao[], inicio: string, fim: string, hoje: string): ResumoEM {
  const doPeriodo = acoes.filter((a) => a.data >= inicio && a.data <= fim && a.status !== "cancelada");
  // "Planejadas" para execução = as que já deveriam ter acontecido
  const vencidas = doPeriodo.filter((a) => a.data <= hoje);
  const realizadas = doPeriodo.filter((a) => a.status === "realizada");

  const adesoes = realizadas
    .filter((a) => a.publico_alvo && a.participantes !== null)
    .map((a) => Math.min(1, a.participantes! / a.publico_alvo!) * 100);

  const ids = new Set(realizadas.map((a) => a.id));
  const sat = satisf.filter((s) => ids.has(s.acao_id) && s.media !== null);
  const totalResp = sat.reduce((s, x) => s + x.respostas, 0);

  const previsto = realizadas.reduce((s, a) => s + (Number(a.orcamento_previsto) || 0), 0);
  const realizado = realizadas.reduce((s, a) => s + (Number(a.orcamento_realizado) || 0), 0);
  const participantes = realizadas.reduce((s, a) => s + (a.participantes ?? 0), 0);

  const porCategoria: Record<string, number> = {};
  doPeriodo.forEach((a) => (porCategoria[a.categoria] = (porCategoria[a.categoria] ?? 0) + 1));

  return {
    planejadas: vencidas.length,
    realizadas: realizadas.length,
    execucao: vencidas.length ? (realizadas.filter((a) => a.data <= hoje).length / vencidas.length) * 100 : null,
    adesaoMedia: adesoes.length ? adesoes.reduce((s, x) => s + x, 0) / adesoes.length : null,
    satisfacaoMedia: totalResp ? sat.reduce((s, x) => s + Number(x.media) * x.respostas, 0) / totalResp : null,
    respostasSatisfacao: totalResp,
    previsto,
    realizado,
    orcamentoUso: previsto > 0 ? (realizado / previsto) * 100 : null,
    custoPorParticipante: realizado > 0 && participantes > 0 ? realizado / participantes : null,
    porCategoria,
  };
}

/** Segundo domingo do mês (Dia das Mães / Dia dos Pais). */
export function segundoDomingo(ano: number, mes: number) {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay(); // 0 = domingo
  const primeiroDomingo = 1 + ((7 - primeiro) % 7);
  return primeiroDomingo + 7;
}

export type DataComemorativa = { id: string; nome: string; mes: number; dia: number | null; regra: string | null; categoria: string; empresa_id: string | null };

/** Dia efetivo da data no ano (nulo = campanha do mês inteiro). */
export function diaDaData(d: DataComemorativa, ano: number): number | null {
  if (d.regra === "segundo_domingo") return segundoDomingo(ano, d.mes);
  return d.dia;
}

export type Pessoa = { id: string; nome: string; data_nascimento: string | null; data_admissao: string };

/** RF-EM04: aniversariantes e aniversários de empresa no mês. */
export function datasDoMes(pessoas: Pessoa[], ano: number, mes: number) {
  const mm = String(mes).padStart(2, "0");
  const aniversarios = pessoas
    .filter((p) => p.data_nascimento?.slice(5, 7) === mm)
    .map((p) => ({ id: p.id, nome: p.nome, dia: Number(p.data_nascimento!.slice(8, 10)) }))
    .sort((a, b) => a.dia - b.dia);
  const tempoDeCasa = pessoas
    .filter((p) => p.data_admissao.slice(5, 7) === mm && Number(p.data_admissao.slice(0, 4)) < ano)
    .map((p) => ({ id: p.id, nome: p.nome, dia: Number(p.data_admissao.slice(8, 10)), anos: ano - Number(p.data_admissao.slice(0, 4)) }))
    .sort((a, b) => a.dia - b.dia);
  return { aniversarios, tempoDeCasa };
}
