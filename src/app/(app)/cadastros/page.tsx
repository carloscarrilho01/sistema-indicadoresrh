import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { ArrowUp, ArrowDown } from "lucide-react";
import {
  criarArea, excluirArea, criarCargo, excluirCargo,
  renomearEtapa, adicionarEtapa, moverEtapa, excluirEtapa,
} from "./actions";

export const metadata: Metadata = { title: "Áreas e cargos" };

export default async function CadastrosPage() {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const [{ data: areas }, { data: cargos }, { data: etapas }, { data: emUso }] = await Promise.all([
    supabase.from("areas").select("id, nome, gestor_nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("cargos").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("etapas_funil").select("id, nome, ordem, tipo").eq("empresa_id", ctx.empresa.id).order("ordem"),
    supabase.from("candidatos").select("etapa_id").eq("empresa_id", ctx.empresa.id).eq("situacao", "ativo"),
  ]);
  const usadas = new Set((emUso ?? []).map((c) => c.etapa_id));
  const listaEtapas = etapas ?? [];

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

        <section className="cartao p-5 lg:col-span-2">
          <h2 className="mb-1 font-semibold text-marinho">Etapas do funil de R&S</h2>
          <p className="mb-4 text-sm text-texto-2">
            Valem para todas as vagas da empresa. &quot;Proposta&quot; e &quot;Contratado&quot; são fixas porque alimentam a taxa de aceite e o cadastro de colaboradores.
          </p>
          <ol className="mb-5 space-y-2">
            {listaEtapas.map((e, i) => {
              const fixa = e.tipo !== "normal";
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-2 rounded-md border border-linha p-2">
                  <span className="w-6 text-center text-sm font-semibold text-texto-2">{i + 1}</span>
                  <FormAcao
                    action={renomearEtapa.bind(null, e.id)}
                    limparAoSalvar={false}
                    botao="Renomear"
                    botaoClasse="btn-secundario py-1.5 text-xs"
                    className="flex flex-1 flex-wrap items-start gap-2 [&>div:first-of-type]:mt-0"
                  >
                    <input name="nome" defaultValue={e.nome} aria-label={`Nome da etapa ${i + 1}`} className="campo max-w-xs flex-1" />
                  </FormAcao>
                  {fixa ? (
                    <span className="text-xs text-texto-2">{e.tipo === "proposta" ? "Fixa · proposta" : "Fixa · final"}</span>
                  ) : (
                    <div className="flex items-center gap-1">
                      <BotaoAcao action={moverEtapa.bind(null, e.id, -1)} className="rounded p-1.5 text-texto-2 hover:bg-fundo disabled:opacity-40">
                        <ArrowUp className="size-4" aria-label="Subir" />
                      </BotaoAcao>
                      <BotaoAcao action={moverEtapa.bind(null, e.id, 1)} className="rounded p-1.5 text-texto-2 hover:bg-fundo">
                        <ArrowDown className="size-4" aria-label="Descer" />
                      </BotaoAcao>
                      {usadas.has(e.id) ? (
                        <span className="ml-1 text-xs text-texto-2" title="Há candidatos nesta etapa">em uso</span>
                      ) : (
                        <BotaoAcao action={excluirEtapa.bind(null, e.id)} confirmar={`Excluir a etapa "${e.nome}"?`} className="ml-1 text-xs text-critico hover:underline">
                          Excluir
                        </BotaoAcao>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <FormAcao action={adicionarEtapa} botao="Adicionar etapa">
            <label className="rotulo" htmlFor="etapa-nome">Nova etapa (entra antes da Proposta)</label>
            <input id="etapa-nome" name="nome" required className="campo max-w-sm" placeholder="Ex.: Dinâmica de grupo" />
          </FormAcao>
        </section>
      </div>
    </>
  );
}
