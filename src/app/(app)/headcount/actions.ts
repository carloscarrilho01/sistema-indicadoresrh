"use server";

import { revalidatePath } from "next/cache";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import type { Resultado } from "@/components/form-acao";

export async function salvarHeadcount(mes: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  if (!/^\d{4}-\d{2}-01$/.test(mes)) return { erro: "Mês inválido." };

  const linhas: { empresa_id: string; area_id: string | null; mes: string; quantidade: number }[] = [];
  for (const [chave, valor] of fd.entries()) {
    if (!chave.startsWith("hc:")) continue;
    const v = String(valor).trim();
    if (!v) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) return { erro: "Use apenas números inteiros." };
    const area = chave.slice(3);
    linhas.push({ empresa_id: ctx.empresa.id, area_id: area === "total" ? null : area, mes, quantidade: n });
  }

  const supabase = await createClient();
  const { error: e1 } = await supabase.from("headcount_mensal").delete().eq("empresa_id", ctx.empresa.id).eq("mes", mes);
  if (e1) return { erro: e1.message };
  if (linhas.length) {
    const { error } = await supabase.from("headcount_mensal").insert(linhas);
    if (error) return { erro: error.message };
  }
  revalidatePath("/headcount");
  revalidatePath("/");
  return { ok: "Headcount salvo." };
}
