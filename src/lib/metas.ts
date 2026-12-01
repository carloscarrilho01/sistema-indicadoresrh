// Metas por indicador (RF-DB02). Ficam em empresas.config.metas; a de turnover em empresas.meta_turnover.
import type { Status } from "@/components/ui";

export type Metas = {
  turnover: number | null;          // % mensal — menor é melhor
  tempo_fechamento: number;         // dias — menor é melhor
  sla: number;                      // % de vagas fechadas no prazo
  retencao90: number;               // %
  enps: number;                     // −100 a 100
  taxa_resposta: number;            // % pesquisa de desligamento
  satisfacao_onboarding: number;    // 1–5
  tarefas_no_prazo: number;         // %
  execucao_endomarketing: number;   // %
  satisfacao_acoes: number;         // 1–5
};

export const METAS_PADRAO: Omit<Metas, "turnover"> = {
  tempo_fechamento: 45,
  sla: 80,
  retencao90: 90,
  enps: 0,
  taxa_resposta: 60,        // meta inicial do PRD
  satisfacao_onboarding: 4,
  tarefas_no_prazo: 85,
  execucao_endomarketing: 80,
  satisfacao_acoes: 4,
};

export const ROTULOS_METAS: Record<keyof Omit<Metas, "turnover">, { rotulo: string; unidade: string }> = {
  tempo_fechamento: { rotulo: "Tempo médio de fechamento de vaga (máx.)", unidade: "dias" },
  sla: { rotulo: "Vagas fechadas dentro do prazo (mín.)", unidade: "%" },
  retencao90: { rotulo: "Retenção 90 dias (mín.)", unidade: "%" },
  enps: { rotulo: "eNPS de saída (mín.)", unidade: "pontos" },
  taxa_resposta: { rotulo: "Taxa de resposta da pesquisa de desligamento (mín.)", unidade: "%" },
  satisfacao_onboarding: { rotulo: "Satisfação do onboarding (mín.)", unidade: "1–5" },
  tarefas_no_prazo: { rotulo: "Tarefas de onboarding no prazo (mín.)", unidade: "%" },
  execucao_endomarketing: { rotulo: "Ações realizadas vs planejadas (mín.)", unidade: "%" },
  satisfacao_acoes: { rotulo: "Satisfação com as ações (mín.)", unidade: "1–5" },
};

export function lerMetas(metaTurnover: number | null, config: unknown): Metas {
  const salvas = (config && typeof config === "object" && "metas" in config ? (config as { metas: Record<string, unknown> }).metas : {}) ?? {};
  const m = { ...METAS_PADRAO } as Metas;
  for (const k of Object.keys(METAS_PADRAO) as (keyof typeof METAS_PADRAO)[]) {
    const v = Number(salvas[k]);
    if (salvas[k] !== undefined && salvas[k] !== null && Number.isFinite(v)) m[k] = v;
  }
  m.turnover = metaTurnover;
  return m;
}

/**
 * Compara valor e meta e devolve status + texto (nunca só cor).
 * "maior": quanto maior melhor. Faixa de atenção = 10% da meta (mín. `margemMin`).
 */
export function avaliar(
  valor: number | null | undefined,
  meta: number | null | undefined,
  sentido: "maior" | "menor",
  margemMin = 0,
): { status: Status; texto: string } | undefined {
  if (valor === null || valor === undefined || meta === null || meta === undefined) return undefined;
  const margem = Math.max(Math.abs(meta) * 0.1, margemMin);
  const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
  if (sentido === "maior") {
    if (valor >= meta) return { status: "ok", texto: `Meta atingida (≥ ${fmt(meta)})` };
    if (valor >= meta - margem) return { status: "atencao", texto: `Perto da meta (${fmt(meta)})` };
    return { status: "critico", texto: `Abaixo da meta (${fmt(meta)})` };
  }
  if (valor <= meta) return { status: "ok", texto: `Meta atingida (≤ ${fmt(meta)})` };
  if (valor <= meta + margem) return { status: "atencao", texto: `Perto da meta (${fmt(meta)})` };
  return { status: "critico", texto: `Acima da meta (${fmt(meta)})` };
}
