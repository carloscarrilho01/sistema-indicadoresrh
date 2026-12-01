import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContexto } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Aviso } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { PAPEIS } from "@/lib/formato";
import { criarEmpresa, salvarConfigEmpresa, adicionarUsuario, removerUsuario, salvarMetas } from "./actions";
import { lerMetas, ROTULOS_METAS } from "@/lib/metas";

export const metadata: Metadata = { title: "Empresas e usuários" };

export default async function EmpresasPage() {
  const ctx = await getContexto();
  if (!ctx.podeEditar && ctx.empresa) redirect("/");

  const supabase = await createClient();
  const eid = ctx.empresa?.id;
  const [{ data: empresa }, { data: membros }, { data: areas }] = eid
    ? await Promise.all([
        supabase
          .from("empresas")
          .select("id, nome, cnpj, meta_turnover, validade_pesquisa_dias, pesquisa_anonima_padrao, config")
          .eq("id", eid)
          .single(),
        supabase
          .from("membros")
          .select("usuario_id, papel, area_id, perfis(nome, email), areas(nome)")
          .eq("empresa_id", eid),
        supabase.from("areas").select("id, nome").eq("empresa_id", eid).order("nome"),
      ])
    : [{ data: null }, { data: [] }, { data: [] }];

  return (
    <>
      <Cabecalho titulo="Empresas e usuários" descricao="Configurações da empresa selecionada e quem tem acesso a ela." />

      {!ctx.empresa && !ctx.isAdminTalent && (
        <Aviso>Seu usuário ainda não está vinculado a nenhuma empresa. Peça acesso ao RH ou à talent.rh.</Aviso>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {empresa && (
          <section className="cartao p-5">
            <h2 className="mb-4 font-semibold text-marinho">Configurações — {empresa.nome}</h2>
            <FormAcao action={salvarConfigEmpresa} limparAoSalvar={false}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="rotulo" htmlFor="cfg-nome">Nome</label>
                  <input id="cfg-nome" name="nome" defaultValue={empresa.nome} className="campo" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="cfg-cnpj">CNPJ</label>
                  <input id="cfg-cnpj" name="cnpj" defaultValue={empresa.cnpj ?? ""} className="campo" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="cfg-meta">Meta de turnover mensal (%)</label>
                  <input id="cfg-meta" name="meta_turnover" inputMode="decimal" defaultValue={empresa.meta_turnover ?? ""} className="campo" placeholder="Ex.: 2,5" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="cfg-val">Validade do link da pesquisa (dias)</label>
                  <input id="cfg-val" name="validade_pesquisa_dias" type="number" min={1} max={90} defaultValue={empresa.validade_pesquisa_dias} className="campo" />
                </div>
                <label className="flex items-center gap-2 self-end pb-2 text-sm">
                  <input type="checkbox" name="pesquisa_anonima_padrao" defaultChecked={empresa.pesquisa_anonima_padrao} className="size-4 accent-ardosia" />
                  Pesquisa anônima por padrão
                </label>
              </div>
            </FormAcao>
          </section>
        )}

        {ctx.isAdminTalent && (
          <section className="cartao p-5">
            <h2 className="mb-1 font-semibold text-marinho">Nova empresa cliente</h2>
            <p className="mb-4 text-sm text-texto-2">Visível só para o admin talent.rh. Os dados de cada empresa ficam isolados.</p>
            <FormAcao action={criarEmpresa} botao="Criar empresa">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="rotulo" htmlFor="nova-nome">Nome</label>
                  <input id="nova-nome" name="nome" required className="campo" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="nova-cnpj">CNPJ</label>
                  <input id="nova-cnpj" name="cnpj" className="campo" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="nova-meta">Meta de turnover (%)</label>
                  <input id="nova-meta" name="meta_turnover" inputMode="decimal" className="campo" />
                </div>
              </div>
            </FormAcao>
          </section>
        )}
      </div>

      {empresa && (
        <section className="cartao mt-6 p-5">
          <h2 className="mb-1 font-semibold text-marinho">Metas dos indicadores</h2>
          <p className="mb-4 text-sm text-texto-2">
            Definem o status (cor + ícone + texto) no painel. Campo vazio volta ao padrão sugerido. A meta de turnover fica nas configurações acima.
          </p>
          <FormAcao action={salvarMetas} limparAoSalvar={false} botao="Salvar metas">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(ROTULOS_METAS) as (keyof typeof ROTULOS_METAS)[]).map((k) => {
                const atual = lerMetas(null, empresa.config)[k];
                return (
                  <div key={k}>
                    <label className="rotulo" htmlFor={`meta-${k}`}>{ROTULOS_METAS[k].rotulo}</label>
                    <div className="flex items-center gap-2">
                      <input id={`meta-${k}`} name={k} inputMode="decimal" defaultValue={atual} className="campo" />
                      <span className="w-14 text-xs text-texto-2">{ROTULOS_METAS[k].unidade}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </FormAcao>
        </section>
      )}

      {empresa && (
        <section className="cartao mt-6 p-5">
          <h2 className="mb-4 font-semibold text-marinho">Usuários com acesso</h2>
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Área</th><th /></tr></thead>
              <tbody>
                {(membros ?? []).map((m) => {
                  const p = m.perfis as unknown as { nome: string; email: string } | null;
                  const a = m.areas as unknown as { nome: string } | null;
                  return (
                    <tr key={m.usuario_id}>
                      <td className="font-medium">{p?.nome}</td>
                      <td className="text-texto-2">{p?.email}</td>
                      <td>{PAPEIS[m.papel]}</td>
                      <td className="text-texto-2">{a?.nome ?? "Todas"}</td>
                      <td className="text-right">
                        {m.usuario_id !== ctx.usuarioId && (
                          <BotaoAcao action={removerUsuario.bind(null, m.usuario_id)} confirmar={`Remover o acesso de ${p?.nome}?`}>Remover</BotaoAcao>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!membros?.length && (
                  <tr><td colSpan={5} className="text-texto-2">Nenhum usuário vinculado. {ctx.isAdminTalent && "Você (admin talent.rh) já vê todas as empresas."}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <h3 className="mt-6 mb-3 text-sm font-semibold text-marinho">Adicionar usuário</h3>
          <FormAcao action={adicionarUsuario} botao="Adicionar">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="rotulo" htmlFor="u-nome">Nome</label>
                <input id="u-nome" name="nome" required className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="u-email">E-mail</label>
                <input id="u-email" name="email" type="email" required className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="u-papel">Perfil</label>
                <select id="u-papel" name="papel" className="campo" defaultValue="rh">
                  <option value="rh">RH da empresa</option>
                  <option value="gestor">Gestor (vê só sua área)</option>
                  <option value="socio">Sócio / diretoria</option>
                </select>
              </div>
              <div>
                <label className="rotulo" htmlFor="u-area">Área (para gestor)</label>
                <select id="u-area" name="area_id" className="campo" defaultValue="">
                  <option value="">—</option>
                  {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                </select>
              </div>
            </div>
          </FormAcao>
        </section>
      )}
    </>
  );
}
