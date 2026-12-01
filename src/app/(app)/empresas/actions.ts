"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getContexto, exigirEdicao, COOKIE_EMPRESA } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Resultado } from "@/components/form-acao";
import { METAS_PADRAO, ROTULOS_METAS } from "@/lib/metas";

function numero(v: FormDataEntryValue | null) {
  const s = String(v ?? "").replace(",", ".").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export async function criarEmpresa(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await getContexto();
  if (!ctx.isAdminTalent) return { erro: "Só o admin talent.rh cria empresas." };

  const nome = String(fd.get("nome") ?? "").trim();
  const cnpj = String(fd.get("cnpj") ?? "").trim() || null;
  const meta = numero(fd.get("meta_turnover"));
  if (!nome) return { erro: "Informe o nome da empresa." };
  if (Number.isNaN(meta)) return { erro: "Meta de turnover inválida." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("empresas")
    .insert({ nome, cnpj, meta_turnover: meta })
    .select("id")
    .single();
  if (error) return { erro: error.message };

  (await cookies()).set(COOKIE_EMPRESA, data.id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 31536000 });
  revalidatePath("/", "layout");
  return { ok: `Empresa "${nome}" criada e selecionada.` };
}

export async function salvarConfigEmpresa(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const meta = numero(fd.get("meta_turnover"));
  const validade = Number(fd.get("validade_pesquisa_dias"));
  if (Number.isNaN(meta)) return { erro: "Meta de turnover inválida." };
  if (!Number.isInteger(validade) || validade < 1 || validade > 90)
    return { erro: "Validade do link deve ser entre 1 e 90 dias." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("empresas")
    .update({
      nome: String(fd.get("nome") ?? ctx.empresa.nome).trim() || ctx.empresa.nome,
      cnpj: String(fd.get("cnpj") ?? "").trim() || null,
      meta_turnover: meta,
      validade_pesquisa_dias: validade,
      pesquisa_anonima_padrao: fd.get("pesquisa_anonima_padrao") === "on",
    })
    .eq("id", ctx.empresa.id);
  if (error) return { erro: error.message };
  revalidatePath("/", "layout");
  return { ok: "Configurações salvas." };
}

/** RF-DB02: metas por indicador (ficam em empresas.config.metas). */
export async function salvarMetas(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data: emp } = await supabase.from("empresas").select("config").eq("id", ctx.empresa.id).single();
  const metas: Record<string, number> = {};
  for (const k of Object.keys(METAS_PADRAO)) {
    const v = numero(fd.get(k));
    if (Number.isNaN(v)) return { erro: `Valor inválido em "${ROTULOS_METAS[k as keyof typeof ROTULOS_METAS].rotulo}".` };
    if (v !== null) metas[k] = v;
  }
  const config = { ...((emp?.config as Record<string, unknown>) ?? {}), metas };
  const { error } = await supabase.from("empresas").update({ config }).eq("id", ctx.empresa.id);
  if (error) return { erro: error.message };
  revalidatePath("/", "layout");
  return { ok: "Metas salvas. O painel já usa os novos valores." };
}

export async function adicionarUsuario(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const papel = String(fd.get("papel") ?? "");
  const areaId = String(fd.get("area_id") ?? "") || null;
  if (!nome || !email) return { erro: "Informe nome e e-mail." };
  if (!["rh", "gestor", "socio"].includes(papel)) return { erro: "Perfil inválido." };
  if (papel === "gestor" && !areaId) return { erro: "Gestor precisa estar ligado a uma área." };

  const admin = createAdminClient();
  let senhaTemporaria: string | null = null;

  // Usuário já existe?
  const { data: existente } = await admin.from("perfis").select("id").eq("email", email).maybeSingle();
  let usuarioId = existente?.id as string | undefined;

  if (!usuarioId) {
    senhaTemporaria = randomBytes(9).toString("base64url");
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: senhaTemporaria,
      email_confirm: true,
      user_metadata: { nome },
    });
    if (error || !data.user) return { erro: error?.message ?? "Não foi possível criar o usuário." };
    usuarioId = data.user.id;
  }

  const supabase = await createClient();
  const { error } = await supabase.from("membros").upsert({
    empresa_id: ctx.empresa.id,
    usuario_id: usuarioId,
    papel,
    area_id: papel === "gestor" ? areaId : null,
  });
  if (error) return { erro: error.message };

  revalidatePath("/empresas");
  return {
    ok: senhaTemporaria
      ? `Usuário criado. Envie ao ${nome}: login ${email} · senha temporária ${senhaTemporaria} (anote agora — ela não será mostrada de novo).`
      : `${nome} já tinha login e foi vinculado(a) a esta empresa.`,
  };
}

export async function removerUsuario(usuarioId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("membros").delete().eq("empresa_id", ctx.empresa.id).eq("usuario_id", usuarioId);
  revalidatePath("/empresas");
}
