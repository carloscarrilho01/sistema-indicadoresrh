import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho } from "@/components/ui";
import { CATEGORIAS_ACAO } from "@/lib/formato";
import { AcaoForm } from "../acao-form";

export const metadata: Metadata = { title: "Nova ação" };

export default async function NovaAcaoPage({ searchParams }: PageProps<"/endomarketing/nova">) {
  const ctx = await exigirEdicao();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: areas } = await supabase.from("areas").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome");
  const data = typeof sp.data === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.data) ? sp.data : new Date().toISOString().slice(0, 10);
  const categoria = typeof sp.categoria === "string" && sp.categoria in CATEGORIAS_ACAO ? sp.categoria : undefined;
  const titulo = typeof sp.titulo === "string" ? sp.titulo.slice(0, 200) : undefined;

  return (
    <>
      <Cabecalho titulo="Nova ação de endomarketing" descricao="Se o público-alvo ficar vazio, o sistema usa o número de colaboradores ativos do público escolhido." />
      <div className="cartao p-5">
        <AcaoForm acao={{ data, categoria, titulo }} areas={areas ?? []} />
      </div>
    </>
  );
}
