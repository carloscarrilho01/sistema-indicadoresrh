import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Vazio } from "@/components/ui";
import { dataBR, TIPOS_DESLIGAMENTO } from "@/lib/formato";
import { SeloPesquisa, situacaoPesquisa } from "./selo-pesquisa";

export const metadata: Metadata = { title: "Desligamentos" };

export default async function DesligamentosPage() {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data } = await supabase
    .from("desligamentos")
    .select(
      "id, tipo, data_desligamento, colaboradores(nome, data_admissao, areas(nome)), convites_desligamento(expira_em, respondido_em, enviado_em, lembrete_enviado_em)",
    )
    .eq("empresa_id", ctx.empresa.id)
    .order("data_desligamento", { ascending: false })
    .limit(300);

  return (
    <>
      <Cabecalho
        titulo="Desligamentos"
        descricao="Cada saída registrada gera um link único da pesquisa de desligamento."
        acoes={
          <Link href="/desligamentos/novo" className="btn-primario">
            <Plus className="size-4" aria-hidden />Registrar desligamento
          </Link>
        }
      />

      {!data?.length ? (
        <Vazio titulo="Nenhum desligamento registrado">
          Registre a saída a partir daqui ou da ficha do colaborador.
        </Vazio>
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela">
            <thead>
              <tr><th>Colaborador</th><th>Área</th><th>Tipo</th><th>Saída</th><th>Pesquisa</th></tr>
            </thead>
            <tbody>
              {data.map((d) => {
                const c = d.colaboradores as unknown as { nome: string; areas: { nome: string } | null } | null;
                const conv = (d.convites_desligamento as unknown as ConvLista[] | ConvLista | null);
                const convite = Array.isArray(conv) ? conv[0] : conv;
                return (
                  <tr key={d.id}>
                    <td className="font-medium">
                      <Link href={`/desligamentos/${d.id}`} className="hover:underline">{c?.nome}</Link>
                    </td>
                    <td className="text-texto-2">{c?.areas?.nome ?? "—"}</td>
                    <td>{TIPOS_DESLIGAMENTO[d.tipo]}</td>
                    <td>{dataBR(d.data_desligamento)}</td>
                    <td><SeloPesquisa situacao={situacaoPesquisa(convite ?? null)} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

type ConvLista = { expira_em: string; respondido_em: string | null; enviado_em: string; lembrete_enviado_em: string | null };
