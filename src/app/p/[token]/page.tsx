import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { FormPesquisa } from "./form-pesquisa";

export const metadata: Metadata = { title: "Pesquisa de desligamento", robots: { index: false } };

type Info =
  | { status: "invalido" }
  | { status: "respondida" | "expirada"; empresa: string }
  | { status: "ok"; empresa: string; anonima: boolean; primeiro_nome: string | null };

export default async function PesquisaPage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("obter_pesquisa_desligamento", { p_token: token });
  const info = (data ?? { status: "invalido" }) as Info;

  return (
    <main className="min-h-screen bg-fundo">
      <header className="bg-marinho px-4 py-6 text-white">
        <div className="mx-auto max-w-xl">
          <p className="text-xs text-nevoa">{"empresa" in info ? info.empresa : "Pesquisa"}</p>
          <h1 className="font-serif text-3xl font-semibold">Pesquisa de desligamento</h1>
        </div>
      </header>
      <div className="mx-auto max-w-xl px-4 py-6">
        {info.status === "ok" ? (
          <FormPesquisa token={token} empresa={info.empresa} anonima={info.anonima} nome={info.primeiro_nome} />
        ) : (
          <div className="cartao p-6 text-center">
            <p className="font-medium text-marinho">
              {info.status === "respondida" && "Esta pesquisa já foi respondida. Obrigado!"}
              {info.status === "expirada" && "Este link expirou."}
              {info.status === "invalido" && "Link inválido."}
            </p>
            {info.status !== "respondida" && (
              <p className="mt-2 text-sm text-texto-2">Se quiser responder, peça um novo link ao RH.</p>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
