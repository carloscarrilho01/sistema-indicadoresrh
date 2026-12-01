"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { paraISO, TIPOS_DESLIGAMENTO } from "@/lib/formato";
import type { Resultado } from "@/components/form-acao";

const diasDepois = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

export async function criarDesligamento(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const colaboradorId = String(fd.get("colaborador_id") ?? "");
  const tipo = String(fd.get("tipo") ?? "");
  const data = paraISO(String(fd.get("data_desligamento") ?? ""));
  const motivo = String(fd.get("motivo_rh") ?? "").trim() || null;
  const anonima = fd.get("anonima") === "on";

  if (!colaboradorId) return { erro: "Selecione o colaborador." };
  if (!(tipo in TIPOS_DESLIGAMENTO)) return { erro: "Selecione o tipo de desligamento." };
  if (!data) return { erro: "Informe a data de saída." };

  const supabase = await createClient();
  const { data: colab } = await supabase
    .from("colaboradores")
    .select("id, data_admissao, status")
    .eq("id", colaboradorId)
    .eq("empresa_id", ctx.empresa.id)
    .single();
  if (!colab) return { erro: "Colaborador não encontrado." };
  if (colab.status !== "ativo") return { erro: "Esse colaborador já está desligado." };
  if (data < colab.data_admissao) return { erro: "A data de saída é anterior à admissão." };

  const { data: emp } = await supabase
    .from("empresas")
    .select("validade_pesquisa_dias")
    .eq("id", ctx.empresa.id)
    .single();

  const { data: desl, error } = await supabase
    .from("desligamentos")
    .insert({
      empresa_id: ctx.empresa.id,
      colaborador_id: colaboradorId,
      tipo,
      data_desligamento: data,
      motivo_rh: motivo,
      created_by: ctx.usuarioId,
    })
    .select("id")
    .single();
  if (error) return { erro: error.message };

  await Promise.all([
    supabase
      .from("colaboradores")
      .update({ status: "desligado", data_desligamento: data })
      .eq("id", colaboradorId),
    supabase.from("convites_desligamento").insert({
      empresa_id: ctx.empresa.id,
      desligamento_id: desl.id,
      anonima,
      expira_em: diasDepois(emp?.validade_pesquisa_dias ?? 15),
    }),
  ]);

  revalidatePath("/desligamentos");
  revalidatePath("/colaboradores");
  revalidatePath("/");
  redirect(`/desligamentos/${desl.id}`);
}

export async function salvarNotas(desligamentoId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const notas = String(fd.get("notas") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.from("entrevistas_desligamento").upsert({
    desligamento_id: desligamentoId,
    empresa_id: ctx.empresa.id,
    notas,
    updated_at: new Date().toISOString(),
  });
  if (error) return { erro: error.message };
  return { ok: "Notas salvas (visíveis só para o RH)." };
}

export async function salvarMotivo(desligamentoId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const tipo = String(fd.get("tipo") ?? "");
  if (!(tipo in TIPOS_DESLIGAMENTO)) return { erro: "Tipo inválido." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("desligamentos")
    .update({ tipo, motivo_rh: String(fd.get("motivo_rh") ?? "").trim() || null })
    .eq("id", desligamentoId)
    .eq("empresa_id", ctx.empresa.id);
  if (error) return { erro: error.message };
  revalidatePath(`/desligamentos/${desligamentoId}`);
  revalidatePath("/");
  return { ok: "Desligamento atualizado." };
}

/** Gera um novo link (ex.: o anterior expirou). Só se ainda não houve resposta. */
export async function renovarLink(desligamentoId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const [{ data: emp }, { data: conv }] = await Promise.all([
    supabase.from("empresas").select("validade_pesquisa_dias").eq("id", ctx.empresa.id).single(),
    supabase.from("convites_desligamento").select("id, respondido_em, anonima").eq("desligamento_id", desligamentoId).maybeSingle(),
  ]);
  if (conv?.respondido_em) return;
  const expira = diasDepois(emp?.validade_pesquisa_dias ?? 15);
  const novoToken = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, 16);

  if (conv) {
    await supabase
      .from("convites_desligamento")
      .update({ token: novoToken, expira_em: expira, enviado_em: new Date().toISOString(), lembrete_enviado_em: null })
      .eq("id", conv.id);
  } else {
    await supabase.from("convites_desligamento").insert({
      empresa_id: ctx.empresa.id,
      desligamento_id: desligamentoId,
      expira_em: expira,
    });
  }
  revalidatePath(`/desligamentos/${desligamentoId}`);
}

export async function marcarLembrete(desligamentoId: string) {
  await exigirEdicao();
  const supabase = await createClient();
  await supabase
    .from("convites_desligamento")
    .update({ lembrete_enviado_em: new Date().toISOString() })
    .eq("desligamento_id", desligamentoId);
  revalidatePath(`/desligamentos/${desligamentoId}`);
  revalidatePath("/desligamentos");
}

/** Desfaz o registro (ex.: lançado por engano). O colaborador volta a ficar ativo. */
export async function excluirDesligamento(desligamentoId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data: d } = await supabase
    .from("desligamentos")
    .select("colaborador_id")
    .eq("id", desligamentoId)
    .eq("empresa_id", ctx.empresa.id)
    .single();
  if (!d) return;
  await supabase.from("desligamentos").delete().eq("id", desligamentoId);
  await supabase.from("colaboradores").update({ status: "ativo", data_desligamento: null }).eq("id", d.colaborador_id);
  revalidatePath("/desligamentos");
  revalidatePath("/");
  redirect("/desligamentos");
}
