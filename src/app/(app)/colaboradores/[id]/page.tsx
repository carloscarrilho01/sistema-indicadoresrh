import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UserMinus } from "lucide-react";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Aviso } from "@/components/ui";
import { dataBR } from "@/lib/formato";
import { ColaboradorForm } from "../colaborador-form";
import { BotaoAcao } from "@/components/form-acao";
import { iniciarOnboardingColaborador } from "../../onboarding/actions";

export const metadata: Metadata = { title: "Colaborador" };

export default async function ColaboradorPage({ params }: PageProps<"/colaboradores/[id]">) {
  const { id } = await params;
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const [{ data: c }, { data: areas }, { data: cargos }, { data: desl }, { data: ob }] = await Promise.all([
    supabase
      .from("colaboradores")
      .select("id, nome, email, cargo_id, area_id, gestor_nome, data_admissao, data_nascimento, status, data_desligamento")
      .eq("id", id)
      .eq("empresa_id", ctx.empresa.id)
      .maybeSingle(),
    supabase.from("areas").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("cargos").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("desligamentos").select("id").eq("colaborador_id", id).maybeSingle(),
    supabase.from("onboardings").select("id").eq("colaborador_id", id).maybeSingle(),
  ]);
  if (!c) notFound();

  return (
    <>
      <Cabecalho
        titulo={c.nome}
        descricao={`Admitido em ${dataBR(c.data_admissao)}`}
        acoes={
          <>
            {ob ? (
              <Link href={`/onboarding/${ob.id}`} className="btn-secundario">Ver onboarding</Link>
            ) : (
              c.status === "ativo" && (
                <BotaoAcao action={iniciarOnboardingColaborador.bind(null, c.id)} className="btn-secundario">
                  Iniciar onboarding
                </BotaoAcao>
              )
            )}
            {c.status === "ativo" ? (
              <Link href={`/desligamentos/novo?colaborador=${c.id}`} className="btn-secundario">
                <UserMinus className="size-4" aria-hidden />Registrar desligamento
              </Link>
            ) : desl ? (
              <Link href={`/desligamentos/${desl.id}`} className="btn-secundario">Ver desligamento</Link>
            ) : null}
          </>
        }
      />
      {c.status === "desligado" && (
        <div className="mb-4"><Aviso>Desligado em {dataBR(c.data_desligamento)}.</Aviso></div>
      )}
      <ColaboradorForm colaborador={c} areas={areas ?? []} cargos={cargos ?? []} />
    </>
  );
}
