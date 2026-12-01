import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { criarArea, excluirArea, criarCargo, excluirCargo } from "./actions";

export const metadata: Metadata = { title: "Áreas e cargos" };

export default async function CadastrosPage() {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const [{ data: areas }, { data: cargos }] = await Promise.all([
    supabase.from("areas").select("id, nome, gestor_nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("cargos").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
  ]);

  return (
    <>
      <Cabecalho
        titulo="Áreas e cargos"
        descricao="Base comum a todos os módulos. Cadastre antes de importar colaboradores — ou deixe a importação criar automaticamente."
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-4 font-semibold text-marinho">Áreas</h2>
          <FormAcao action={criarArea} botao="Adicionar área" className="mb-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="rotulo" htmlFor="area-nome">Nome</label>
                <input id="area-nome" name="nome" required className="campo" placeholder="Ex.: Comercial" />
              </div>
              <div>
                <label className="rotulo" htmlFor="area-gestor">Gestor responsável</label>
                <input id="area-gestor" name="gestor_nome" className="campo" />
              </div>
            </div>
          </FormAcao>
          <table className="tabela">
            <thead><tr><th>Área</th><th>Gestor</th><th /></tr></thead>
            <tbody>
              {(areas ?? []).map((a) => (
                <tr key={a.id}>
                  <td className="font-medium">{a.nome}</td>
                  <td className="text-texto-2">{a.gestor_nome ?? "—"}</td>
                  <td className="text-right">
                    <BotaoAcao action={excluirArea.bind(null, a.id)} confirmar={`Excluir a área "${a.nome}"?`}>Excluir</BotaoAcao>
                  </td>
                </tr>
              ))}
              {!areas?.length && <tr><td colSpan={3} className="text-texto-2">Nenhuma área cadastrada.</td></tr>}
            </tbody>
          </table>
        </section>

        <section className="cartao p-5">
          <h2 className="mb-4 font-semibold text-marinho">Cargos</h2>
          <FormAcao action={criarCargo} botao="Adicionar cargo" className="mb-5">
            <label className="rotulo" htmlFor="cargo-nome">Nome</label>
            <input id="cargo-nome" name="nome" required className="campo" placeholder="Ex.: Analista de RH" />
          </FormAcao>
          <table className="tabela">
            <thead><tr><th>Cargo</th><th /></tr></thead>
            <tbody>
              {(cargos ?? []).map((c) => (
                <tr key={c.id}>
                  <td className="font-medium">{c.nome}</td>
                  <td className="text-right">
                    <BotaoAcao action={excluirCargo.bind(null, c.id)} confirmar={`Excluir o cargo "${c.nome}"?`}>Excluir</BotaoAcao>
                  </td>
                </tr>
              ))}
              {!cargos?.length && <tr><td colSpan={2} className="text-texto-2">Nenhum cargo cadastrado.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
