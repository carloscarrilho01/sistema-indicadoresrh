import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { dataBR } from "@/lib/formato";
import { FormAcaoPesquisa } from "./form-acao-pesquisa";

export const metadata: Metadata = { title: "Avalie a ação", robots: { index: false } };

type Info =
  | { status: "invalido" }
  | { status: "expirada"; empresa: string }
  | { status: "indisponivel"; empresa: string; titulo: string; data: string }
  | { status: "ok"; empresa: string; titulo: string; data: string };

export default async function PesquisaAcaoPage({ params }: PageProps<"/p/a/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("obter_pesquisa_acao", { p_token: token });
  const info = (data ?? { status: "invalido" }) as Info;

  return (
    <main className="min-h-screen bg-fundo">
      <header className="bg-marinho px-4 py-6 text-white">
        <div className="mx-auto max-w-xl">
          <p className="text-xs text-nevoa">{"empresa" in info ? info.empresa : "Pesquisa"}</p>
          <h1 className="font-serif text-3xl font-semibold">{"titulo" in info ? info.titulo : "Avalie a ação"}</h1>
        </div>
      </header>
      <div className="mx-auto max-w-xl px-4 py-6">
        {info.status === "ok" ? (
          <FormAcaoPesquisa token={token} empresa={info.empresa} />
        ) : (
          <div className="cartao p-6 text-center font-medium text-marinho">
            {info.status === "indisponivel" && `A avaliação abre no dia da ação (${dataBR(info.data)}).`}
            {info.status === "expirada" && "O prazo para avaliar esta ação terminou."}
            {info.status === "invalido" && "Link inválido."}
          </div>
        )}
      </div>
    </main>
  );
}
