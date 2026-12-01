import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Upload } from "lucide-react";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Vazio } from "@/components/ui";
import { dataBR } from "@/lib/formato";

export const metadata: Metadata = { title: "Colaboradores" };

export default async function ColaboradoresPage({ searchParams }: PageProps<"/colaboradores">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "ativo";
  const area = typeof sp.area === "string" ? sp.area : "";
  const busca = typeof sp.q === "string" ? sp.q.trim() : "";

  const supabase = await createClient();
  let q = supabase
    .from("colaboradores")
    .select("id, nome, email, gestor_nome, data_admissao, data_desligamento, status, areas(nome), cargos(nome)")
    .eq("empresa_id", ctx.empresa.id)
    .order("nome")
    .limit(500);
  if (status !== "todos") q = q.eq("status", status);
  if (area) q = q.eq("area_id", area);
  if (busca) q = q.ilike("nome", `%${busca}%`);

  const [{ data: colabs }, { data: areas }] = await Promise.all([
    q,
    supabase.from("areas").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
  ]);

  return (
    <>
      <Cabecalho
        titulo="Colaboradores"
        descricao="O cadastro de colaboradores liga todos os módulos: turnover, onboarding e endomarketing."
        acoes={
          ctx.podeEditar && (
            <>
              <Link href="/colaboradores/importar" className="btn-secundario"><Upload className="size-4" aria-hidden />Importar planilha</Link>
              <Link href="/colaboradores/novo" className="btn-primario"><Plus className="size-4" aria-hidden />Novo colaborador</Link>
            </>
          )
        }
      />

      <form className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="rotulo" htmlFor="q">Buscar</label>
          <input id="q" name="q" defaultValue={busca} className="campo w-56" placeholder="Nome" />
        </div>
        <div>
          <label className="rotulo" htmlFor="status">Situação</label>
          <select id="status" name="status" defaultValue={status} className="campo">
            <option value="ativo">Ativos</option>
            <option value="desligado">Desligados</option>
            <option value="todos">Todos</option>
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="area">Área</label>
          <select id="area" name="area" defaultValue={area} className="campo">
            <option value="">Todas</option>
            {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>
        <button className="btn-secundario">Filtrar</button>
      </form>

      {!colabs?.length ? (
        <Vazio titulo="Nenhum colaborador encontrado">
          {ctx.podeEditar && "Importe a planilha de colaboradores para começar rápido."}
        </Vazio>
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela">
            <thead>
              <tr><th>Nome</th><th>Área</th><th>Cargo</th><th>Gestor</th><th>Admissão</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {colabs.map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">
                    {ctx.podeEditar ? <Link href={`/colaboradores/${c.id}`} className="hover:underline">{c.nome}</Link> : c.nome}
                  </td>
                  <td className="text-texto-2">{(c.areas as unknown as { nome: string } | null)?.nome ?? "—"}</td>
                  <td className="text-texto-2">{(c.cargos as unknown as { nome: string } | null)?.nome ?? "—"}</td>
                  <td className="text-texto-2">{c.gestor_nome ?? "—"}</td>
                  <td>{dataBR(c.data_admissao)}</td>
                  <td>
                    {c.status === "ativo" ? (
                      <span className="text-ok">● Ativo</span>
                    ) : (
                      <span className="text-texto-2">○ Desligado em {dataBR(c.data_desligamento)}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-linha px-4 py-2 text-xs text-texto-2">{colabs.length} registro(s)</p>
        </div>
      )}
    </>
  );
}
