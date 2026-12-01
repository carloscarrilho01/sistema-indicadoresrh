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

export async function excluirCargo(id: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("cargos").delete().eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/cadastros");
}
