import ExcelJS from "exceljs";
import { type NextRequest } from "next/server";
import { getContexto } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { lerPeriodo } from "@/lib/periodo";
import { carregarConsolidado } from "@/lib/indicadores/consolidado";
import {
  TIPOS_DESLIGAMENTO, STATUS_VAGA, MOTIVO_VAGA, TIPO_CONTRATO, ORIGENS, FASES_ONBOARDING, RESPONSAVEIS,
  CATEGORIAS_ACAO, STATUS_ACAO, CANAIS, mesCurto,
} from "@/lib/formato";

const MARINHO = "FF0E1626";

type Linha = Record<string, string | number | Date | null | undefined>;

function aba(wb: ExcelJS.Workbook, nome: string, colunas: { header: string; key: string; width?: number; fmt?: string }[], linhas: Linha[]) {
  const ws = wb.addWorksheet(nome, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = colunas.map((c) => ({ header: c.header, key: c.key, width: c.width ?? 18, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const cab = ws.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MARINHO } };
  ws.addRows(linhas);
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colunas.length } };
  return ws;
}

const data = (iso: string | null | undefined) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`) : null);
const pct = (v: number | null) => (v === null ? null : v / 100);

export async function GET(request: NextRequest) {
  const ctx = await getContexto();
  if (!ctx.empresa || !ctx.podeEditar) return new Response("Sem permissão para exportar.", { status: 403 });

  const sp = Object.fromEntries(request.nextUrl.searchParams);
  const periodo = lerPeriodo(sp);
  const area = typeof sp.area === "string" && sp.area ? sp.area : null;
  const eid = ctx.empresa.id;
  const supabase = await createClient();

  const [c, { data: colabs }, { data: desls }, { data: vagas }, { data: cands }, { data: tarefas }, { data: acoes }] = await Promise.all([
    carregarConsolidado(supabase, {
      empresaId: eid,
      metaTurnover: ctx.empresa.meta_turnover !== null ? Number(ctx.empresa.meta_turnover) : null,
      podeEditar: true,
      meses: periodo.meses,
      inicio: periodo.inicio,
      fim: periodo.fim,
      area,
    }),
    supabase.from("colaboradores").select("nome, email, gestor_nome, data_admissao, data_nascimento, data_desligamento, status, areas(nome), cargos(nome)").eq("empresa_id", eid).order("nome").limit(10000),
    supabase.from("desligamentos").select("tipo, data_desligamento, motivo_rh, colaboradores(nome, data_admissao, areas(nome), cargos(nome))").eq("empresa_id", eid).gte("data_desligamento", periodo.inicio).lte("data_desligamento", periodo.fim).order("data_desligamento"),
    supabase.from("vagas").select("id, titulo, motivo, tipo_contrato, quantidade, data_abertura, prazo, data_fechamento, status, custo, gestor_nome, areas(nome)").eq("empresa_id", eid).order("data_abertura"),
    supabase.from("candidatos").select("nome, origem, situacao, motivo_saida, data_contratacao, anonimizado, vagas(titulo), etapas_funil(nome)").eq("empresa_id", eid).limit(20000),
    supabase.from("onboarding_tarefas").select("fase, titulo, responsavel, prazo, status, concluida_em, onboardings(data_admissao, colaboradores(nome))").eq("empresa_id", eid).gte("prazo", periodo.inicio).lte("prazo", periodo.fim).order("prazo").limit(20000),
    supabase.from("acoes_endomarketing").select("titulo, data, categoria, canal, status, publico_alvo, participantes, orcamento_previsto, orcamento_realizado, responsavel").eq("empresa_id", eid).gte("data", periodo.inicio).lte("data", periodo.fim).order("data"),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "Painel de Indicadores de RH — talent.rh";
  wb.created = new Date();

  // Resumo
  const resumo: [string, string, number | string | null, string][] = [
    ["Contratação", "Vagas abertas", c.rs.vagasAbertas, "0"],
    ["Contratação", "Tempo médio de fechamento (dias)", c.rs.tempoMedioFechamento, "0"],
    ["Contratação", "Vagas dentro do SLA", pct(c.rs.dentroSla), "0%"],
    ["Contratação", "Candidatos por vaga", c.rs.candidatosPorVaga, "0.0"],
    ["Contratação", "Taxa de aceite de proposta", pct(c.rs.taxaAceite), "0%"],
    ["Contratação", "Fonte que mais contrata", c.rs.fonteQueMaisContrata ? ORIGENS[c.rs.fonteQueMaisContrata] : null, "@"],
    ["Contratação", "Retenção 90 dias", pct(c.rs.retencao90), "0%"],
    ["Contratação", "Custo por contratação (R$)", c.rs.custoPorContratacao, '"R$" #,##0.00'],
    ["Retenção", "Turnover médio mensal", pct(c.turnover.turnoverMedio), "0.0%"],
    ["Retenção", "Turnover voluntário médio", pct(c.turnover.turnoverVoluntarioMedio), "0.0%"],
    ["Retenção", "Turnover precoce (< 90 dias)", pct(c.turnover.turnoverPrecoce), "0.0%"],
    ["Retenção", "Admissões no período", c.turnover.admissoes, "0"],
    ["Retenção", "Desligamentos no período", c.turnover.desligamentos, "0"],
    ["Retenção", "Tempo médio de casa na saída (meses)", c.turnover.tempoMedioCasaMeses, "0.0"],
    ["Retenção", "eNPS de saída", c.pesquisa.suficiente ? c.pesquisa.enps ?? null : null, "0"],
    ["Retenção", "Taxa de resposta (desligamento)", pct(c.taxaResposta), "0%"],
    ["Integração", "Onboardings em andamento", c.onboarding.emAndamento, "0"],
    ["Integração", "Tarefas concluídas no prazo", pct(c.onboarding.noPrazo), "0%"],
    ["Integração", "Tarefas atrasadas hoje", c.onboarding.totalAtrasadas, "0"],
    ["Integração", "Satisfação do onboarding (1–5)", c.satisfacaoOb, "0.0"],
    ["Integração", "Participação na integração", pct(c.onboarding.participacaoIntegracao), "0%"],
    ["Engajamento", "Ações realizadas vs planejadas", pct(c.endomarketing.execucao), "0%"],
    ["Engajamento", "Adesão média", pct(c.endomarketing.adesaoMedia), "0%"],
    ["Engajamento", "Satisfação média com as ações (1–5)", c.endomarketing.satisfacaoMedia, "0.0"],
    ["Engajamento", "Orçamento realizado (R$)", c.endomarketing.realizado, '"R$" #,##0.00'],
    ["Engajamento", "Orçamento previsto (R$)", c.endomarketing.previsto, '"R$" #,##0.00'],
    ["Engajamento", "Custo por participante (R$)", c.endomarketing.custoPorParticipante, '"R$" #,##0.00'],
  ];
  const wsResumo = wb.addWorksheet("Resumo");
  wsResumo.columns = [{ width: 16 }, { width: 44 }, { width: 18 }];
  wsResumo.addRow([`${ctx.empresa.nome} — indicadores de ${mesCurto(periodo.inicio)} a ${mesCurto(periodo.meses.at(-1)!)}`]).font = { bold: true, size: 14, color: { argb: MARINHO } };
  wsResumo.addRow([`Gerado em ${new Date().toLocaleString("pt-BR")} · pesquisas exibidas só com 3+ respostas (LGPD)`]).font = { italic: true, color: { argb: "FF4A5868" } };
  wsResumo.addRow([]);
  const cab = wsResumo.addRow(["Módulo", "Indicador", "Valor"]);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MARINHO } };
  resumo.forEach(([m, i, v, f]) => {
    const r = wsResumo.addRow([m, i, v ?? "—"]);
    if (v !== null) r.getCell(3).numFmt = f;
  });

  aba(wb, "Turnover mensal", [
    { header: "Mês", key: "mes", width: 12 },
    { header: "Headcount", key: "hc", fmt: "0.0" },
    { header: "Headcount informado?", key: "inf" },
    { header: "Admissões", key: "adm" },
    { header: "Desligamentos", key: "desl" },
    { header: "Voluntários", key: "vol" },
    { header: "Turnover", key: "to", fmt: "0.00%" },
    { header: "Turnover voluntário", key: "tov", fmt: "0.00%" },
  ], c.turnover.meses.map((m) => ({
    mes: mesCurto(m.mes), hc: m.headcount, inf: m.headcountInformado ? "Sim" : "Não (cadastro)", adm: m.admissoes,
    desl: m.desligamentos, vol: m.voluntarios, to: pct(m.turnover), tov: pct(m.turnoverVoluntario),
  })));

  type Rel = { nome: string } | null;
  aba(wb, "Colaboradores", [
    { header: "Nome", key: "nome", width: 30 }, { header: "E-mail", key: "email", width: 28 }, { header: "Área", key: "area" },
    { header: "Cargo", key: "cargo", width: 24 }, { header: "Gestor", key: "gestor" }, { header: "Admissão", key: "adm", fmt: "dd/mm/yyyy" },
    { header: "Nascimento", key: "nasc", fmt: "dd/mm/yyyy" }, { header: "Desligamento", key: "desl", fmt: "dd/mm/yyyy" }, { header: "Situação", key: "st" },
  ], (colabs ?? []).map((x) => ({
    nome: x.nome, email: x.email, area: (x.areas as unknown as Rel)?.nome, cargo: (x.cargos as unknown as Rel)?.nome, gestor: x.gestor_nome,
    adm: data(x.data_admissao), nasc: data(x.data_nascimento), desl: data(x.data_desligamento), st: x.status === "ativo" ? "Ativo" : "Desligado",
  })));

  aba(wb, "Desligamentos", [
    { header: "Colaborador", key: "nome", width: 30 }, { header: "Área", key: "area" }, { header: "Cargo", key: "cargo", width: 24 },
    { header: "Admissão", key: "adm", fmt: "dd/mm/yyyy" }, { header: "Saída", key: "saida", fmt: "dd/mm/yyyy" }, { header: "Tipo", key: "tipo", width: 26 },
    { header: "Motivo (RH)", key: "motivo", width: 40 },
  ], (desls ?? []).map((d) => {
    const col = d.colaboradores as unknown as { nome: string; data_admissao: string; areas: Rel; cargos: Rel };
    return { nome: col?.nome, area: col?.areas?.nome, cargo: col?.cargos?.nome, adm: data(col?.data_admissao), saida: data(d.data_desligamento), tipo: TIPOS_DESLIGAMENTO[d.tipo], motivo: d.motivo_rh };
  }));

  aba(wb, "Vagas", [
    { header: "Vaga", key: "titulo", width: 30 }, { header: "Área", key: "area" }, { header: "Gestor", key: "gestor" }, { header: "Motivo", key: "motivo" },
    { header: "Contratação", key: "tipo" }, { header: "Posições", key: "qtd" }, { header: "Abertura", key: "ab", fmt: "dd/mm/yyyy" },
    { header: "Prazo", key: "prazo", fmt: "dd/mm/yyyy" }, { header: "Fechamento", key: "fech", fmt: "dd/mm/yyyy" }, { header: "Status", key: "st" },
    { header: "Custo (R$)", key: "custo", fmt: '"R$" #,##0.00' },
  ], (vagas ?? []).map((v) => ({
    titulo: v.titulo, area: (v.areas as unknown as Rel)?.nome, gestor: v.gestor_nome, motivo: MOTIVO_VAGA[v.motivo], tipo: TIPO_CONTRATO[v.tipo_contrato],
    qtd: v.quantidade, ab: data(v.data_abertura), prazo: data(v.prazo), fech: data(v.data_fechamento), st: STATUS_VAGA[v.status], custo: v.custo === null ? null : Number(v.custo),
  })));

  const SIT: Record<string, string> = { ativo: "Em processo", reprovado: "Reprovado", desistiu: "Desistiu", contratado: "Contratado" };
  aba(wb, "Candidatos", [
    { header: "Vaga", key: "vaga", width: 30 }, { header: "Candidato", key: "nome", width: 28 }, { header: "Origem", key: "origem" },
    { header: "Etapa", key: "etapa", width: 22 }, { header: "Situação", key: "sit" }, { header: "Motivo de saída", key: "motivo", width: 36 },
    { header: "Contratação", key: "contr", fmt: "dd/mm/yyyy" },
  ], (cands ?? []).map((x) => ({
    vaga: (x.vagas as unknown as { titulo: string } | null)?.titulo, nome: x.nome, origem: ORIGENS[x.origem], etapa: (x.etapas_funil as unknown as Rel)?.nome,
    sit: SIT[x.situacao], motivo: x.motivo_saida, contr: data(x.data_contratacao),
  })));

  const ST_T: Record<string, string> = { pendente: "Pendente", concluida: "Concluída", nao_aplica: "Não se aplica" };
  aba(wb, "Onboarding — tarefas", [
    { header: "Colaborador", key: "nome", width: 28 }, { header: "Admissão", key: "adm", fmt: "dd/mm/yyyy" }, { header: "Fase", key: "fase" },
    { header: "Tarefa", key: "tarefa", width: 40 }, { header: "Responsável", key: "resp" }, { header: "Prazo", key: "prazo", fmt: "dd/mm/yyyy" },
    { header: "Status", key: "st" }, { header: "Concluída em", key: "conc", fmt: "dd/mm/yyyy" },
  ], (tarefas ?? []).map((t) => {
    const o = t.onboardings as unknown as { data_admissao: string; colaboradores: { nome: string } } | null;
    return { nome: o?.colaboradores?.nome, adm: data(o?.data_admissao), fase: FASES_ONBOARDING[t.fase], tarefa: t.titulo, resp: RESPONSAVEIS[t.responsavel], prazo: data(t.prazo), st: ST_T[t.status], conc: data(t.concluida_em) };
  }));

  aba(wb, "Endomarketing", [
    { header: "Data", key: "data", fmt: "dd/mm/yyyy", width: 12 }, { header: "Ação", key: "titulo", width: 34 }, { header: "Categoria", key: "cat", width: 22 },
    { header: "Canal", key: "canal" }, { header: "Status", key: "st" }, { header: "Público-alvo", key: "alvo" }, { header: "Participantes", key: "part" },
    { header: "Adesão", key: "ades", fmt: "0%" }, { header: "Previsto (R$)", key: "prev", fmt: '"R$" #,##0.00' }, { header: "Realizado (R$)", key: "real", fmt: '"R$" #,##0.00' },
    { header: "Responsável", key: "resp" },
  ], (acoes ?? []).map((a) => ({
    data: data(a.data), titulo: a.titulo, cat: CATEGORIAS_ACAO[a.categoria], canal: CANAIS[a.canal], st: STATUS_ACAO[a.status], alvo: a.publico_alvo,
    part: a.participantes, ades: a.publico_alvo && a.participantes !== null ? a.participantes / a.publico_alvo : null,
    prev: a.orcamento_previsto === null ? null : Number(a.orcamento_previsto), real: a.orcamento_realizado === null ? null : Number(a.orcamento_realizado), resp: a.responsavel,
  })));

  // LGPD: registra quem exportou o quê
  await supabase.from("registro_acesso").insert({
    empresa_id: eid,
    usuario_id: ctx.usuarioId,
    acao: "exportou",
    recurso: `excel:${periodo.de}..${periodo.ate}${area ? `:area=${area}` : ""}`,
  });

  const buffer = await wb.xlsx.writeBuffer();
  const nomeArquivo = `indicadores-rh_${ctx.empresa.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "-").toLowerCase()}_${periodo.de}_a_${periodo.ate}.xlsx`;
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomeArquivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
