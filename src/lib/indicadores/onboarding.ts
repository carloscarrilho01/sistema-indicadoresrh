// Indicadores do módulo Onboarding (PRD). Funções puras.

export type TarefaOB = {
  onboarding_id: string;
  responsavel: string;
  tipo: string;
  prazo: string;
  status: string;
  concluida_em: string | null;
};

export type OnboardingOB = { id: string; status: string; data_admissao: string };

export type ResumoOB = {
  emAndamento: number;
  noPrazo: number | null;          // % concluídas no prazo ÷ vencidas
  tarefasVencidas: number;
  atrasadasPorResponsavel: Record<string, number>;
  totalAtrasadas: number;
  participacaoIntegracao: number | null;
  admitidosComIntegracao: number;
};

export function calcularOnboarding(
  onboardings: OnboardingOB[],
  tarefas: TarefaOB[],
  inicio: string,
  fim: string,
  hoje: string,
): ResumoOB {
  const ativos = onboardings.filter((o) => o.status !== "cancelado");
  const doPeriodo = new Set(ativos.filter((o) => o.data_admissao >= inicio && o.data_admissao <= fim).map((o) => o.id));
  const validas = new Set(ativos.map((o) => o.id));
  const ts = tarefas.filter((t) => validas.has(t.onboarding_id) && t.status !== "nao_aplica");

  // Conclusão no prazo: entre as tarefas já vencidas (do período), quantas foram concluídas até o prazo
  const vencidas = ts.filter((t) => doPeriodo.has(t.onboarding_id) && t.prazo < hoje);
  const noPrazo = vencidas.filter((t) => t.status === "concluida" && t.concluida_em && t.concluida_em <= t.prazo).length;

  // Atrasadas hoje (independe do período: é o que trava o processo agora)
  const emAndamento = new Set(ativos.filter((o) => o.status === "em_andamento").map((o) => o.id));
  const atrasadas = ts.filter((t) => emAndamento.has(t.onboarding_id) && t.status === "pendente" && t.prazo < hoje);
  const porResp: Record<string, number> = {};
  atrasadas.forEach((t) => (porResp[t.responsavel] = (porResp[t.responsavel] ?? 0) + 1));

  // Participação na integração: admitidos do período cujo encontro já deveria ter ocorrido
  const integ = ts.filter((t) => t.tipo === "integracao" && doPeriodo.has(t.onboarding_id) && t.prazo < hoje);
  const porOb = new Map<string, boolean>();
  integ.forEach((t) => porOb.set(t.onboarding_id, (porOb.get(t.onboarding_id) ?? false) || t.status === "concluida"));
  const participaram = [...porOb.values()].filter(Boolean).length;

  return {
    emAndamento: emAndamento.size,
    noPrazo: vencidas.length ? (noPrazo / vencidas.length) * 100 : null,
    tarefasVencidas: vencidas.length,
    atrasadasPorResponsavel: porResp,
    totalAtrasadas: atrasadas.length,
    participacaoIntegracao: porOb.size ? (participaram / porOb.size) * 100 : null,
    admitidosComIntegracao: porOb.size,
  };
}

/** Retenção 90 dias pelo cadastro: admitidos no período há 90+ dias que seguiam ativos no 90º dia. */
export function retencao90(
  colabs: { data_admissao: string; data_desligamento: string | null }[],
  inicio: string,
  fim: string,
  hoje: string,
) {
  const mais90 = (iso: string) => new Date(Date.parse(iso) + 90 * 86_400_000).toISOString().slice(0, 10);
  const aval = colabs.filter((c) => c.data_admissao >= inicio && c.data_admissao <= fim && mais90(c.data_admissao) <= hoje);
  const retidos = aval.filter((c) => !c.data_desligamento || c.data_desligamento > mais90(c.data_admissao));
  return { taxa: aval.length ? (retidos.length / aval.length) * 100 : null, avaliados: aval.length };
}

export type PesquisaOB = Record<"30" | "60" | "90", { respostas: number; suficiente: boolean; media?: number; notas?: Record<string, number> }>;
