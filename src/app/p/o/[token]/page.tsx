import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { dataBR } from "@/lib/formato";
import { FormOnboarding } from "./form-onboarding";

export const metadata: Metadata = { title: "Pesquisa de integração", robots: { index: false } };

type Info =
  | { status: "invalido" }
  | { status: "respondida" | "expirada"; empresa: string }
  | { status: "indisponivel"; empresa: string; disponivel_em: string }
  | { status: "ok"; empresa: string; marco: number; anonima: boolean; primeiro_nome: string };

export default async function PesquisaOnboardingPage({ params }: PageProps<"/p/o/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("obter_pesquisa_onboarding", { p_token: token });
  const info = (data ?? { status: "invalido" }) as Info;

  return (
    <main className="min-h-screen bg-fundo">
      <header className="bg-marinho px-4 py-6 text-white">
        <div className="mx-auto max-w-xl">
          <p className="text-xs text-nevoa">{"empresa" in info ? info.empresa : "Pesquisa"}</p>
          <h1 className="font-serif text-3xl font-semibold">
            {info.status === "ok" ? `Seus primeiros ${info.marco} dias` : "Pesquisa de integração"}
          </h1>
        </div>
      </header>
      <div className="mx-auto max-w-xl px-4 py-6">
        {info.status === "ok" ? (
          <FormOnboarding token={token} empresa={info.empresa} marco={info.marco} anonima={info.anonima} nome={info.primeiro_nome} />
        ) : (
          <div className="cartao p-6 text-center">
            <p className="font-medium text-marinho">
              {info.status === "respondida" && "Esta pesquisa já foi respondida. Obrigado!"}
              {info.status === "expirada" && "Este link expirou."}
              {info.status === "indisponivel" && `Esta pesquisa abre em ${dataBR(info.disponivel_em)}.`}
              {info.status === "invalido" && "Link inválido."}
            </p>
            {info.status === "expirada" && <p className="mt-2 text-sm text-texto-2">Se quiser responder, fale com o RH.</p>}
          </div>
        )}
      </div>
    </main>
  );
}
