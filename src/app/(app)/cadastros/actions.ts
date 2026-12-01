"use server";

import { revalidatePath } from "next/cache";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import type { Resultado } from "@/components/form-acao";

export async function criarArea(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  const gestor = String(fd.get("gestor_nome") ?? "").trim() || null;
  if (!nome) return { erro: "Informe o nome da área." };

  const supabase = await createClient();
  const { error } = await supabase.from("areas").insert({ empresa_id: ctx.empresa.id, nome, gestor_nome: gestor });
  if (error) return { erro: error.code === "23505" ? "Já existe uma área com esse nome." : error.message };
  revalidatePath("/cadastros");
  return { ok: `Área "${nome}" criada.` };
}

export async function excluirArea(id: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("areas").delete().eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/cadastros");
}

export async function criarCargo(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  if (!nome) return { erro: "Informe o nome do cargo." };

  const supabase = await createClient();
  const { error } = await supabase.from("cargos").insert({ empresa_id: ctx.empresa.id, nome });
  if (error) return { erro: error.code === "23505" ? "Já existe um cargo com esse nome." : error.message };
  revalidatePath("/cadastros");
  return { ok: `Cargo "${nome}" criado.` };
}

// ---------------------------------------------------------------------
// Etapas do funil de R&S
// ---------------------------------------------------------------------

async function etapasDaEmpresa(eid: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("etapas_funil").select("id, ordem, tipo").eq("empresa_id", eid).order("ordem");
  return { supabase, etapas: data ?? [] };
}

export async function renomearEtapa(id: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  if (!nome) return { erro: "Informe o nome." };
  const supabase = await createClient();
  const { error } = await supabase.from("etapas_funil").update({ nome }).eq("id", id).eq("empresa_id", ctx.empresa.id);
  if (error) return { erro: error.message };
  revalidatePath("/cadastros");
  return { ok: "Salvo." };
}

/** Nova etapa entra logo antes da "Proposta". */
export async function adicionarEtapa(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  if (!nome) return { erro: "Informe o nome da etapa." };
  const { supabase, etapas } = await etapasDaEmpresa(ctx.empresa.id);
  const maior = Math.max(0, ...etapas.map((e) => e.ordem));
  const { data: nova, error } = await supabase
    .from("etapas_funil")
    .insert({ empresa_id: ctx.empresa.id, nome, ordem: maior + 1, tipo: "normal" })
    .select("id")
    .single();
  if (error) return { erro: error.message };

  const ids = etapas.map((e) => e.id);
  const posProposta = etapas.findIndex((e) => e.tipo === "proposta");
  ids.splice(posProposta >= 0 ? posProposta : ids.length - 1, 0, nova.id);
  const { error: e2 } = await supabase.rpc("reordenar_etapas", { p_empresa: ctx.empresa.id, p_ids: ids });
  if (e2) return { erro: e2.message };
  revalidatePath("/cadastros");
  return { ok: `Etapa "${nome}" adicionada antes da Proposta.` };
}

export async function moverEtapa(id: string, direcao: -1 | 1) {
  const ctx = await exigirEdicao();
  const { supabase, etapas } = await etapasDaEmpresa(ctx.empresa.id);
  const i = etapas.findIndex((e) => e.id === id);
  const j = i + direcao;
  if (i < 0 || j < 0 || j >= etapas.length || etapas[j].tipo === "contratado") return;
  const ids = etapas.map((e) => e.id);
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await supabase.rpc("reordenar_etapas", { p_empresa: ctx.empresa.id, p_ids: ids });
  revalidatePath("/cadastros");
}

export async function excluirEtapa(id: string) {
  await exigirEdicao();
  const supabase = await createClient();
  await supabase.rpc("excluir_etapa", { p_etapa: id });
  revalidatePath("/cadastros");
}

export async function excluirCargo(id: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("cargos").delete().eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/cadastros");
}
