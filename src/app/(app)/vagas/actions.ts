"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { paraISO, STATUS_VAGA, MOTIVO_VAGA, TIPO_CONTRATO, ORIGENS } from "@/lib/formato";
import type { Resultado } from "@/components/form-acao";

function valor(fd: FormData, k: string) {
  // Aceita "2.500,50" (pt-BR) e "2500.50"
  let s = String(fd.get(k) ?? "").replace(/[R$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function lerVaga(fd: FormData) {
  return {
    titulo: String(fd.get("titulo") ?? "").trim(),
    cargo_id: String(fd.get("cargo_id") ?? "") || null,
    area_id: String(fd.get("area_id") ?? "") || null,
    gestor_nome: String(fd.get("gestor_nome") ?? "").trim() || null,
    motivo: String(fd.get("motivo") ?? ""),
    tipo_contrato: String(fd.get("tipo_contrato") ?? ""),
    salario_min: valor(fd, "salario_min"),
    salario_max: valor(fd, "salario_max"),
    quantidade: Number(fd.get("quantidade") ?? 1) || 1,
    data_abertura: paraISO(String(fd.get("data_abertura") ?? "")),
    prazo: paraISO(String(fd.get("prazo") ?? "")),
    custo: valor(fd, "custo"),
    desligamento_id: String(fd.get("desligamento_id") ?? "") || null,
    observacoes: String(fd.get("observacoes") ?? "").trim() || null,
  };
}

function validar(v: ReturnType<typeof lerVaga>): string | null {
  if (!v.titulo) return "Informe o título da vaga.";
  if (!(v.motivo in MOTIVO_VAGA)) return "Escolha o motivo da vaga.";
  if (!(v.tipo_contrato in TIPO_CONTRATO)) return "Escolha o tipo de contratação.";
  if (!v.data_abertura) return "Informe a data de abertura.";
  if (v.prazo && v.prazo < v.data_abertura) return "O prazo não pode ser anterior à abertura.";
  if ([v.salario_min, v.salario_max, v.custo].some((x) => Number.isNaN(x))) return "Valores em R$ inválidos.";
  if (v.salario_min && v.salario_max && v.salario_min > v.salario_max) return "Salário mínimo maior que o máximo.";
  return null;
}

export async function salvarVaga(id: string | null, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const v = lerVaga(fd);
  const erro = validar(v);
  if (erro) return { erro };
  if (v.motivo !== "substituicao") v.desligamento_id = null;

  const supabase = await createClient();
  if (id) {
    const { error } = await supabase.from("vagas").update(v).eq("id", id).eq("empresa_id", ctx.empresa.id);
    if (error) return { erro: error.message };
    revalidatePath(`/vagas/${id}`);
    revalidatePath("/vagas");
    return { ok: "Vaga atualizada." };
  }
  const { data, error } = await supabase
    .from("vagas")
    .insert({ ...v, empresa_id: ctx.empresa.id, created_by: ctx.usuarioId })
    .select("id")
    .single();
  if (error) return { erro: error.message };
  revalidatePath("/vagas");
  redirect(`/vagas/${data.id}`);
}

export async function mudarStatusVaga(id: string, status: string) {
  const ctx = await exigirEdicao();
  if (!(status in STATUS_VAGA)) return;
  const supabase = await createClient();
  const encerra = status === "fechada" || status === "cancelada";
  await supabase
    .from("vagas")
    .update({ status, data_fechamento: encerra ? new Date().toISOString().slice(0, 10) : null })
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id);
  revalidatePath(`/vagas/${id}`);
  revalidatePath("/vagas");
  revalidatePath("/");
}

export async function excluirVaga(id: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("vagas").delete().eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/vagas");
  redirect("/vagas");
}

// ---------------------------------------------------------------------
// Candidatos
// ---------------------------------------------------------------------

export async function adicionarCandidato(vagaId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  const origem = String(fd.get("origem") ?? "");
  if (!nome) return { erro: "Informe o nome do candidato." };
  if (!(origem in ORIGENS)) return { erro: "Escolha a origem." };

  const supabase = await createClient();
  const { data: primeira } = await supabase
    .from("etapas_funil")
    .select("id, ordem")
    .eq("empresa_id", ctx.empresa.id)
    .order("ordem")
    .limit(1)
    .single();

  const { error } = await supabase.from("candidatos").insert({
    empresa_id: ctx.empresa.id,
    vaga_id: vagaId,
    nome,
    email: String(fd.get("email") ?? "").trim() || null,
    telefone: String(fd.get("telefone") ?? "").trim() || null,
    origem,
    etapa_id: primeira?.id ?? null,
    ordem_max: primeira?.ordem ?? 1,
  });
  if (error) return { erro: error.message };

  // Primeiro candidato coloca a vaga "em andamento"
  await supabase.from("vagas").update({ status: "em_andamento" }).eq("id", vagaId).eq("status", "aberta");
  revalidatePath(`/vagas/${vagaId}`);
  return { ok: `${nome} adicionado(a) à triagem.` };
}

/** Move o candidato para outra etapa (exceto "contratado", que usa contratarCandidato). */
export async function moverCandidato(candidatoId: string, etapaId: string): Promise<{ erro?: string }> {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const [{ data: etapa }, { data: cand }] = await Promise.all([
    supabase.from("etapas_funil").select("id, ordem, tipo").eq("id", etapaId).eq("empresa_id", ctx.empresa.id).single(),
    supabase.from("candidatos").select("id, vaga_id, ordem_max, situacao").eq("id", candidatoId).eq("empresa_id", ctx.empresa.id).single(),
  ]);
  if (!etapa || !cand) return { erro: "Etapa ou candidato não encontrado." };
  if (etapa.tipo === "contratado") return { erro: "Use a opção Contratar para informar a data de admissão." };
  if (cand.situacao === "contratado") return { erro: "Candidato já contratado." };

  const { error } = await supabase
    .from("candidatos")
    .update({
      etapa_id: etapa.id,
      ordem_max: Math.max(cand.ordem_max, etapa.ordem),
      situacao: "ativo",
      motivo_saida: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", candidatoId);
  if (error) return { erro: error.message };
  revalidatePath(`/vagas/${cand.vaga_id}`);
  return {};
}

/** RF-RS04: reprovação ou desistência, com motivo, na etapa atual. */
export async function encerrarCandidato(candidatoId: string, situacao: "reprovado" | "desistiu", motivo: string): Promise<{ erro?: string }> {
  const ctx = await exigirEdicao();
  if (!motivo.trim()) return { erro: "Informe o motivo." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("candidatos")
    .update({ situacao, motivo_saida: motivo.trim(), updated_at: new Date().toISOString() })
    .eq("id", candidatoId)
    .eq("empresa_id", ctx.empresa.id)
    .neq("situacao", "contratado")
    .select("vaga_id")
    .single();
  if (error) return { erro: error.message };
  revalidatePath(`/vagas/${data.vaga_id}`);
  return {};
}

/**
 * RF-RS05: contratar cria o colaborador automaticamente (entra no cadastro e, na Fase 3, no onboarding).
 * Se a vaga atingiu a quantidade de posições, ela é fechada.
 */
export async function contratarCandidato(candidatoId: string, dataAdmissao: string): Promise<{ erro?: string; vagaFechada?: boolean }> {
  const ctx = await exigirEdicao();
  const admissao = paraISO(dataAdmissao);
  if (!admissao) return { erro: "Informe a data de admissão." };

  const supabase = await createClient();
  const { data: cand } = await supabase
    .from("candidatos")
    .select("id, nome, email, situacao, vaga_id, vagas(id, cargo_id, area_id, gestor_nome, quantidade, status)")
    .eq("id", candidatoId)
    .eq("empresa_id", ctx.empresa.id)
    .single();
  if (!cand) return { erro: "Candidato não encontrado." };
  if (cand.situacao === "contratado") return { erro: "Candidato já contratado." };
  const vaga = cand.vagas as unknown as { id: string; cargo_id: string | null; area_id: string | null; gestor_nome: string | null; quantidade: number; status: string };

  const { data: etapa } = await supabase
    .from("etapas_funil")
    .select("id, ordem")
    .eq("empresa_id", ctx.empresa.id)
    .eq("tipo", "contratado")
    .single();

  const { data: colab, error: e1 } = await supabase
    .from("colaboradores")
    .insert({
      empresa_id: ctx.empresa.id,
      nome: cand.nome,
      email: cand.email,
      cargo_id: vaga.cargo_id,
      area_id: vaga.area_id,
      gestor_nome: vaga.gestor_nome,
      data_admissao: admissao,
    })
    .select("id")
    .single();
  if (e1) return { erro: e1.message };

  const { error: e2 } = await supabase
    .from("candidatos")
    .update({
      situacao: "contratado",
      etapa_id: etapa?.id ?? null,
      ordem_max: etapa?.ordem ?? 99,
      colaborador_id: colab.id,
      data_contratacao: admissao,
      motivo_saida: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", candidatoId);
  if (e2) return { erro: e2.message };

  // RF-ON01: contratado entra direto na trilha de onboarding
  await supabase.rpc("iniciar_onboarding", { p_colaborador: colab.id, p_modelo: null });

  const { count } = await supabase
    .from("candidatos")
    .select("id", { count: "exact", head: true })
    .eq("vaga_id", vaga.id)
    .eq("situacao", "contratado");

  let vagaFechada = false;
  if ((count ?? 0) >= vaga.quantidade && vaga.status !== "fechada") {
    await supabase.from("vagas").update({ status: "fechada", data_fechamento: admissao }).eq("id", vaga.id);
    vagaFechada = true;
  }

  revalidatePath(`/vagas/${vaga.id}`);
  revalidatePath("/vagas");
  revalidatePath("/colaboradores");
  revalidatePath("/onboarding");
  revalidatePath("/");
  return { vagaFechada };
}

export async function excluirCandidato(candidatoId: string): Promise<{ erro?: string }> {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data } = await supabase
    .from("candidatos")
    .delete()
    .eq("id", candidatoId)
    .eq("empresa_id", ctx.empresa.id)
    .select("vaga_id")
    .single();
  if (data) revalidatePath(`/vagas/${data.vaga_id}`);
  return {};
}
