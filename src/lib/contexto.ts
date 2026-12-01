import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Papel = "admin" | "rh" | "gestor" | "socio";

export type Empresa = { id: string; nome: string; meta_turnover: number | null };

export type Contexto = {
  usuarioId: string;
  nome: string;
  email: string;
  isAdminTalent: boolean;
  empresas: Empresa[];
  empresa: Empresa | null;
  papel: Papel | null;
  areaGestor: string | null;
  podeEditar: boolean;
};

export const COOKIE_EMPRESA = "empresa_id";

/** Usuário logado, empresas que ele acessa e a empresa selecionada. */
export const getContexto = cache(async (): Promise<Contexto> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const [{ data: perfil }, { data: empresas }, { data: membros }] = await Promise.all([
    supabase.from("perfis").select("nome, email, is_admin_talent").eq("id", auth.user.id).single(),
    supabase.from("empresas").select("id, nome, meta_turnover").order("nome"),
    supabase.from("membros").select("empresa_id, papel, area_id").eq("usuario_id", auth.user.id),
  ]);

  const lista = (empresas ?? []) as Empresa[];
  const cookieStore = await cookies();
  const escolhida = cookieStore.get(COOKIE_EMPRESA)?.value;
  const empresa = lista.find((e) => e.id === escolhida) ?? lista[0] ?? null;

  const isAdminTalent = Boolean(perfil?.is_admin_talent);
  const membro = membros?.find((m) => m.empresa_id === empresa?.id);
  const papel: Papel | null = isAdminTalent ? "admin" : (membro?.papel ?? null);

  return {
    usuarioId: auth.user.id,
    nome: perfil?.nome ?? auth.user.email ?? "",
    email: perfil?.email ?? auth.user.email ?? "",
    isAdminTalent,
    empresas: lista,
    empresa,
    papel,
    areaGestor: papel === "gestor" ? (membro?.area_id ?? null) : null,
    podeEditar: papel === "admin" || papel === "rh",
  };
});

/** Exige empresa selecionada; devolve o contexto com empresa garantida. */
export async function exigirEmpresa() {
  const ctx = await getContexto();
  if (!ctx.empresa) redirect("/empresas");
  return ctx as Contexto & { empresa: Empresa };
}

/** Exige perfil de edição (RH ou admin) na empresa atual. */
export async function exigirEdicao() {
  const ctx = await exigirEmpresa();
  if (!ctx.podeEditar) redirect("/");
  return ctx;
}
