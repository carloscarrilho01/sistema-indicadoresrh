import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Aviso } from "@/components/ui";
import { dataBR } from "@/lib/formato";
import { VagaForm, type VagaDados } from "../vaga-form";

export const metadata: Metadata = { title: "Nova vaga" };

export default async function NovaVagaPage({ searchParams }: PageProps<"/vagas/nova">) {
  const ctx = await exigirEdicao();
  const sp = await searchParams;
  const desligamentoId = typeof sp.desligamento === "string" ? sp.desligamento : null;
  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: areas }, { data: cargos }, { data: desls }] = await Promise.all([
    supabase.from("areas").select("id, nome").eq("empresa_id", eid).order("nome"),
    supabase.from("cargos").select("id, nome").eq("empresa_id", eid).order("nome"),
    supabase
      .from("desligamentos")
      .select("id, data_desligamento, colaboradores(nome, cargo_id, area_id, gestor_nome, cargos(nome))")
      .eq("empresa_id", eid)
      .order("data_desligamento", { ascending: false })
      .limit(100),
  ]);

  type D = { id: string; data_desligamento: string; colaboradores: { nome: string; cargo_id: string | null; area_id: string | null; gestor_nome: string | null; cargos: { nome: string } | null } };
  const lista = (desls ?? []) as unknown as D[];
  const origem = lista.find((d) => d.id === desligamentoId);

  // RF-DS05 / RF-RS06: vaga de substituição já preenchida a partir do desligamento
  const inicial: VagaDados = origem
    ? {
        titulo: origem.colaboradores.cargos?.nome ?? "",
        cargo_id: origem.colaboradores.cargo_id,
        area_id: origem.colaboradores.area_id,
        gestor_nome: origem.colaboradores.gestor_nome,
        motivo: "substituicao",
        desligamento_id: origem.id,
      }
    : {};

  return (
    <>
      <Cabecalho titulo="Abrir vaga" />
      {origem && (
        <div className="mb-4">
          <Aviso>Vaga de substituição de <b>{origem.colaboradores.nome}</b> (saída em {dataBR(origem.data_desligamento)}).</Aviso>
        </div>
      )}
      <div className="cartao p-5">
        <VagaForm
          vaga={inicial}
          areas={areas ?? []}
          cargos={cargos ?? []}
          desligamentos={lista.map((d) => ({ id: d.id, nome: `${d.colaboradores.nome} — saída ${dataBR(d.data_desligamento)}` }))}
        />
      </div>
    </>
  );
}
