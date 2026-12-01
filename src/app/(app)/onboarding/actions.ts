"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEdicao, exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { FASES_ONBOARDING, RESPONSAVEIS } from "@/lib/formato";
import type { Resultado } from "@/components/form-acao";

function revalidar(onboardingId?: string) {
  revalidatePath("/onboarding");
  revalidatePath("/onboarding/pendencias");
  if (onboardingId) revalidatePath(`/onboarding/${onboardingId}`);
  revalidatePath("/");
}

/** RF-ON01: início manual (o automático acontece ao contratar no R&S). */
export async function iniciarOnboarding(_p: Resultado, fd: FormData): Promise<Resultado> {
  await exigirEdicao();
  const colaborador = String(fd.get("colaborador_id") ?? "");
  const modelo = String(fd.get("modelo_id") ?? "") || null;
  if (!colaborador) return { erro: "Selecione o colaborador." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("iniciar_onboarding", { p_colaborador: colaborador, p_modelo: modelo });
  if (error) return { erro: error.message };
  revalidar();
  redirect(`/onboarding/${data}`);
}

export async function iniciarOnboardingColaborador(colaboradorId: string) {
  await exigirEdicao();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("iniciar_onboarding", { p_colaborador: colaboradorId, p_modelo: null });
  if (error) throw new Error(error.message);
  revalidar();
  redirect(`/onboarding/${data}`);
}

/** Concluir / reabrir / marcar "não se aplica". Gestor pode concluir as do próprio time. */
export async function mudarTarefa(tarefaId: string, status: "pendente" | "concluida" | "nao_aplica"): Promise<{ erro?: string }> {
  await exigirEmpresa();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("concluir_tarefa_onboarding", { p_tarefa: tarefaId, p_status: status });
  if (error) return { erro: error.message };
  if (data === "sem_permissao") return { erro: "Você não é responsável por esta tarefa." };
  if (data !== "ok") return { erro: "Não foi possível atualizar a tarefa." };
  revalidar();
  return {};
}

export async function adicionarTarefa(onboardingId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const titulo = String(fd.get("titulo") ?? "").trim();
  const fase = String(fd.get("fase") ?? "");
  const responsavel = String(fd.get("responsavel") ?? "");
  const prazo = String(fd.get("prazo") ?? "");
  if (!titulo) return { erro: "Informe a tarefa." };
  if (!(fase in FASES_ONBOARDING) || !(responsavel in RESPONSAVEIS)) return { erro: "Fase ou responsável inválido." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo)) return { erro: "Informe o prazo." };
  const supabase = await createClient();
  const { error } = await supabase.from("onboarding_tarefas").insert({
    onboarding_id: onboardingId,
    empresa_id: ctx.empresa.id,
    titulo,
    fase,
    responsavel,
    prazo,
    ordem: 100,
  });
  if (error) return { erro: error.message };
  // Se a trilha estava concluída, volta a ficar em andamento
  await supabase.from("onboardings").update({ status: "em_andamento", concluido_em: null }).eq("id", onboardingId).eq("status", "concluido");
  revalidar(onboardingId);
  return { ok: "Tarefa adicionada." };
}

export async function excluirTarefa(tarefaId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data } = await supabase.from("onboarding_tarefas").delete().eq("id", tarefaId).eq("empresa_id", ctx.empresa.id).select("onboarding_id").single();
  revalidar(data?.onboarding_id);
}

export async function cancelarOnboarding(onboardingId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("onboardings").update({ status: "cancelado" }).eq("id", onboardingId).eq("empresa_id", ctx.empresa.id);
  revalidar(onboardingId);
}

export async function reativarOnboarding(onboardingId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("onboardings").update({ status: "em_andamento", concluido_em: null }).eq("id", onboardingId).eq("empresa_id", ctx.empresa.id);
  revalidar(onboardingId);
}

export async function excluirOnboarding(onboardingId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("onboardings").delete().eq("id", onboardingId).eq("empresa_id", ctx.empresa.id);
  revalidar();
  redirect("/onboarding");
}

export async function marcarPesquisaEnviada(conviteId: string, onboardingId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase
    .from("convites_onboarding")
    .update({ enviado_em: new Date().toISOString() })
    .eq("id", conviteId)
    .eq("empresa_id", ctx.empresa.id);
  revalidar(onboardingId);
}

// ---------------------------------------------------------------------
// Modelos de trilha
// ---------------------------------------------------------------------

export async function criarModelo(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  const cargo = String(fd.get("cargo_id") ?? "") || null;
  const copiarDe = String(fd.get("copiar_de") ?? "") || null;
  if (!nome) return { erro: "Informe o nome do modelo." };

  const supabase = await createClient();
  const { data: modelo, error } = await supabase
    .from("modelos_trilha")
    .insert({ empresa_id: ctx.empresa.id, nome, cargo_id: cargo })
    .select("id")
    .single();
  if (error) return { erro: error.message };

  if (copiarDe) {
    const { data: tarefas } = await supabase
      .from("modelo_tarefas")
      .select("fase, titulo, responsavel, dias, tipo, ordem")
      .eq("modelo_id", copiarDe);
    if (tarefas?.length) {
      await supabase.from("modelo_tarefas").insert(tarefas.map((t) => ({ ...t, modelo_id: modelo.id, empresa_id: ctx.empresa.id })));
    }
  }
  revalidatePath("/onboarding/modelos");
  redirect(`/onboarding/modelos?modelo=${modelo.id}`);
}

export async function salvarModelo(modeloId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  if (!nome) return { erro: "Informe o nome." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("modelos_trilha")
    .update({ nome, cargo_id: String(fd.get("cargo_id") ?? "") || null })
    .eq("id", modeloId)
    .eq("empresa_id", ctx.empresa.id);
  if (error) return { erro: error.message };
  revalidatePath("/onboarding/modelos");
  return { ok: "Modelo salvo." };
}

export async function tornarPadrao(modeloId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("modelos_trilha").update({ padrao: false }).eq("empresa_id", ctx.empresa.id).eq("padrao", true);
  await supabase.from("modelos_trilha").update({ padrao: true }).eq("id", modeloId).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/onboarding/modelos");
}

export async function excluirModelo(modeloId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("modelos_trilha").delete().eq("id", modeloId).eq("empresa_id", ctx.empresa.id).eq("padrao", false);
  revalidatePath("/onboarding/modelos");
  redirect("/onboarding/modelos");
}

export async function adicionarTarefaModelo(modeloId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const titulo = String(fd.get("titulo") ?? "").trim();
  const fase = String(fd.get("fase") ?? "");
  const responsavel = String(fd.get("responsavel") ?? "");
  const dias = Number(fd.get("dias"));
  if (!titulo) return { erro: "Informe a tarefa." };
  if (!(fase in FASES_ONBOARDING) || !(responsavel in RESPONSAVEIS)) return { erro: "Fase ou responsável inválido." };
  if (!Number.isInteger(dias) || dias < -60 || dias > 180) return { erro: "Prazo deve ser entre -60 e 180 dias da admissão." };
  const supabase = await createClient();
  const { error } = await supabase.from("modelo_tarefas").insert({
    modelo_id: modeloId,
    empresa_id: ctx.empresa.id,
    titulo,
    fase,
    responsavel,
    dias,
    tipo: fd.get("integracao") === "on" ? "integracao" : "tarefa",
    ordem: dias,
  });
  if (error) return { erro: error.message };
  revalidatePath("/onboarding/modelos");
  return { ok: "Tarefa incluída no modelo. Vale para os próximos onboardings." };
}

export async function excluirTarefaModelo(tarefaId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("modelo_tarefas").delete().eq("id", tarefaId).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/onboarding/modelos");
}
