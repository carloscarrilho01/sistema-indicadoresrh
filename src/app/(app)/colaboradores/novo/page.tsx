import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho } from "@/components/ui";
import { ColaboradorForm } from "../colaborador-form";

export const metadata: Metadata = { title: "Novo colaborador" };

export default async function NovoColaboradorPage() {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const [{ data: areas }, { data: cargos }] = await Promise.all([
    supabase.from("areas").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("cargos").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
  ]);
  return (
    <>
      <Cabecalho titulo="Novo colaborador" />
      <ColaboradorForm areas={areas ?? []} cargos={cargos ?? []} />
    </>
  );
}
