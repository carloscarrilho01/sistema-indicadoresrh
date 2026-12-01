import "server-only";
// Carrega e calcula todos os indicadores dos 4 módulos para o painel executivo e o relatório mensal.
import type { createClient } from "@/lib/supabase/server";
import { calcularTurnover } from "./turnover";
import { calcularRS } from "./rs";
import { calcularOnboarding, type PesquisaOB } from "./onboarding";
import { calcularEndomarketing, type SatisfacaoAcao } from "./endomarketing";
import { situacaoPesquisa } from "@/app/(app)/desligamentos/selo-pesquisa";
import { lerMetas } from "@/lib/metas";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type PesquisaDesl = {
  respostas: number;
  suficiente: boolean;
  enps?: number;
  notas?: Record<string, number>;
  motivos?: Record<string, number>;
  voltaria?: { sim: number; talvez: number; nao: number };
};

export type ItemAgenda = { data: string; tipo: "acao" | "onboarding" | "vaga"; titulo: string; href: string };

export async function carregarConsolidado(
  supabase: Supabase,
  opts: { empresaId: string; metaTurnover: number | null; podeEditar: boolean; meses: string[]; inicio: string; fim: string; area: string | null },
) {
  const { empresaId: eid, meses, inicio, fim, area } = opts;
  const hoje = new Date().toISOString().slice(0, 10);
  const em30 = new Date(Date.parse(hoje) + 30 * 86_400_000).toISOString().slice(0, 10);

  let qVagas = supabase.from("vagas").select("id, titulo, status, data_abertura, prazo, data_fechamento, custo, area_id").eq("empresa_id", eid);
  if (area) qVagas = qVagas.eq("area_id", area);

  const [
    { data: emp }, { data: colabs }, { data: desls }, { data: hcs }, { data: areas }, { data: pesq }, convRes,
    { data: vagas }, { data: cands }, { data: etapas }, { data: obs }, { data: obTarefas }, { data: pesqOb },
    { data: acoes }, { data: satAcoes }, { data: convOb },
  ] = await Promise.all([
    supabase.from("empresas").select("config").eq("id", eid).single(),
    supabase.from("colaboradores").select("id, nome, area_id, data_admissao, data_desligamento").eq("empresa_id", eid).limit(5000),
    supabase.from("desligamentos").select("colaborador_id, tipo, data_desligamento").eq("empresa_id", eid).limit(5000),
    supabase.from("headcount_mensal").select("area_id, mes, quantidade").eq("empresa_id", eid).gte("mes", meses[0]),
    supabase.from("areas").select("id, nome").eq("empresa_id", eid).order("nome"),
    supabase.rpc("indicadores_pesquisa_desligamento", { p_empresa: eid, p_inicio: inicio, p_fim: fim, p_area: area }),
    opts.podeEditar
      ? supabase
          .from("convites_desligamento")
          .select("desligamento_id, expira_em, respondido_em, enviado_em, lembrete_enviado_em, desligamentos(data_desligamento, colaboradores(nome, area_id))")
          .eq("empresa_id", eid)
      : Promise.resolve({ data: null }),
    qVagas.limit(2000),
    supabase
      .from("candidatos")
      .select("vaga_id, origem, ordem_max, situacao, data_contratacao, colaborador_id, colaboradores(id, data_admissao, data_desligamento)")
      .eq("empresa_id", eid)
      .limit(10000),
    supabase.from("etapas_funil").select("id, nome, ordem, tipo").eq("empresa_id", eid).order("ordem"),
    supabase.from("onboardings").select("id, status, data_admissao, colaboradores(nome, area_id)").eq("empresa_id", eid).limit(2000),
    supabase.from("onboarding_tarefas").select("onboarding_id, responsavel, tipo, prazo, status, concluida_em").eq("empresa_id", eid).limit(20000),
    supabase.rpc("indicadores_pesquisa_onboarding", { p_empresa: eid, p_inicio: inicio, p_fim: fim, p_area: area }),
    supabase
      .from("acoes_endomarketing")
      .select("id, titulo, data, categoria, status, publico, area_id, publico_alvo, participantes, orcamento_previsto, orcamento_realizado")
      .eq("empresa_id", eid)
      .gte("data", inicio)
      .lte("data", em30 > fim ? em30 : fim)
      .limit(2000),
    supabase.rpc("satisfacao_acoes", { p_empresa: eid }),
    opts.podeEditar
      ? supabase.from("convites_onboarding").select("onboarding_id, marco, disponivel_em, respondido_em").eq("empresa_id", eid).gte("disponivel_em", hoje).lte("disponivel_em", em30)
      : Promise.resolve({ data: [] }),
  ]);

  const metas = lerMetas(opts.metaTurnover, emp?.config);

  // Desligamento / turnover
  const turnover = calcularTurnover(colabs ?? [], desls ?? [], hcs ?? [], meses, area, hoje);
  const pesquisa = (pesq ?? { respostas: 0, suficiente: false }) as PesquisaDesl;

  type Conv = { desligamento_id: string; expira_em: string; respondido_em: string | null; enviado_em: string; lembrete_enviado_em: string | null; desligamentos: { data_desligamento: string; colaboradores: { nome: string; area_id: string | null } } };
  const convs = ((convRes.data ?? []) as unknown as Conv[]).filter((c) => {
    const d = c.desligamentos?.data_desligamento;
    return d && d >= inicio && d <= fim && (!area || c.desligamentos.colaboradores?.area_id === area);
  });
  const taxaResposta = convs.length ? (convs.filter((c) => c.respondido_em).length / convs.length) * 100 : null;
  const paraLembrar = convs.filter((c) => situacaoPesquisa(c) === "lembrar").length;

  const atual = turnover.meses[turnover.meses.length - 1];
  const areasAcima =
    metas.turnover !== null && !area
      ? (areas ?? [])
          .map((a) => ({ id: a.id, nome: a.nome, to: calcularTurnover(colabs ?? [], desls ?? [], hcs ?? [], [atual.mes], a.id, hoje).meses[0].turnover }))
          .filter((a) => a.to !== null && a.to > metas.turnover!)
      : [];

  // R&S
  const vagaIds = new Set((vagas ?? []).map((v) => v.id));
  const candsArea = (cands ?? []).filter((c) => vagaIds.has(c.vaga_id));
  const rs = calcularRS(
    (vagas ?? []).map((v) => ({ ...v, custo: v.custo === null ? null : Number(v.custo) })),
    candsArea,
    etapas ?? [],
    candsArea.flatMap((c) => {
      const col = c.colaboradores as unknown as { id: string; data_admissao: string; data_desligamento: string | null } | null;
      return col ? [col] : [];
    }),
    inicio,
    fim,
    hoje,
  );
  const abertas = (vagas ?? []).filter((v) => v.status === "aberta" || v.status === "em_andamento");
  const vagasForaSla = abertas.filter((v) => v.prazo && v.prazo < hoje);

  // Onboarding
  type ObRow = { id: string; status: string; data_admissao: string; colaboradores: { nome: string; area_id: string | null } | null };
  const obsArea = ((obs ?? []) as unknown as ObRow[]).filter((o) => !area || o.colaboradores?.area_id === area);
  const onboarding = calcularOnboarding(obsArea, obTarefas ?? [], inicio, fim, hoje);
  const pOb = (pesqOb ?? {}) as Partial<PesquisaOB>;
  const marcosOk = (["30", "60", "90"] as const).map((m) => pOb[m]).filter((x) => x?.suficiente);
  const satisfacaoOb = marcosOk.length
    ? marcosOk.reduce((s, x) => s + x!.media! * x!.respostas, 0) / marcosOk.reduce((s, x) => s + x!.respostas, 0)
    : null;
  const respostasOb = (["30", "60", "90"] as const).reduce((s, m) => s + (pOb[m]?.respostas ?? 0), 0);
  const notasOb = (["90", "60", "30"] as const).map((m) => [m, pOb[m]] as const).find(([, v]) => v?.suficiente);

  // Endomarketing (gestor/filtro de área: ações para todos ou da área)
  const acoesArea = (acoes ?? [])
    .filter((a) => !area || a.publico !== "area" || a.area_id === area)
    .map((a) => ({
      ...a,
      orcamento_previsto: a.orcamento_previsto === null ? null : Number(a.orcamento_previsto),
      orcamento_realizado: a.orcamento_realizado === null ? null : Number(a.orcamento_realizado),
    }));
  const endomarketing = calcularEndomarketing(acoesArea, (satAcoes ?? []) as SatisfacaoAcao[], inicio, fim, hoje);

  // Próximos 30 dias
  const obPorId = new Map(obsArea.map((o) => [o.id, o]));
  const agenda: ItemAgenda[] = [
    ...acoesArea
      .filter((a) => a.data >= hoje && a.data <= em30 && a.status !== "cancelada")
      .map((a) => ({ data: a.data, tipo: "acao" as const, titulo: a.titulo, href: `/endomarketing/${a.id}` })),
    ...((convOb ?? []) as { onboarding_id: string; marco: number; disponivel_em: string; respondido_em: string | null }[])
      .filter((c) => obPorId.get(c.onboarding_id)?.status === "em_andamento")
      .map((c) => ({
        data: c.disponivel_em,
        tipo: "onboarding" as const,
        titulo: `${obPorId.get(c.onboarding_id)!.colaboradores?.nome} completa ${c.marco} dias`,
        href: `/onboarding/${c.onboarding_id}`,
      })),
    ...obsArea
      .filter((o) => o.status === "em_andamento" && o.data_admissao >= hoje && o.data_admissao <= em30)
      .map((o) => ({ data: o.data_admissao, tipo: "onboarding" as const, titulo: `Admissão de ${o.colaboradores?.nome}`, href: `/onboarding/${o.id}` })),
    ...abertas
      .filter((v) => v.prazo && v.prazo >= hoje && v.prazo <= em30)
      .map((v) => ({ data: v.prazo!, tipo: "vaga" as const, titulo: `Prazo da vaga ${v.titulo}`, href: `/vagas/${v.id}` })),
  ].sort((a, b) => a.data.localeCompare(b.data));

  return {
    hoje,
    metas,
    areas: areas ?? [],
    turnover,
    pesquisa,
    taxaResposta,
    paraLembrar,
    areasAcima,
    rs,
    vagasForaSla,
    onboarding,
    satisfacaoOb,
    respostasOb,
    notasOb: notasOb ? { marco: notasOb[0], notas: notasOb[1]!.notas! } : null,
    endomarketing,
    agenda,
  };
}

export type Consolidado = Awaited<ReturnType<typeof carregarConsolidado>>;
