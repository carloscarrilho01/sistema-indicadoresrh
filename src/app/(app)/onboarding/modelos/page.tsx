import type { Metadata } from "next";
import Link from "next/link";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Aviso } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { FASES_ONBOARDING, RESPONSAVEIS } from "@/lib/formato";
import {
  criarModelo, salvarModelo, tornarPadrao, excluirModelo, adicionarTarefaModelo, excluirTarefaModelo,
} from "../actions";

export const metadata: Metadata = { title: "Modelos de trilha" };

function prazoTexto(d: number) {
  if (d === 0) return "no dia da admissão";
  return d < 0 ? `${-d} dia(s) antes` : `${d} dia(s) depois`;
}

export default async function ModelosPage({ searchParams }: PageProps<"/onboarding/modelos">) {
  const ctx = await exigirEdicao();
  const sp = await searchParams;
  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: modelos }, { data: cargos }] = await Promise.all([
    supabase.from("modelos_trilha").select("id, nome, cargo_id, padrao, cargos(nome)").eq("empresa_id", eid).order("padrao", { ascending: false }).order("nome"),
    supabase.from("cargos").select("id, nome").eq("empresa_id", eid).order("nome"),
  ]);
  const lista = modelos ?? [];
  const atual = lista.find((m) => m.id === sp.modelo) ?? lista.find((m) => m.padrao) ?? lista[0];

  const { data: tarefas } = atual
    ? await supabase.from("modelo_tarefas").select("id, fase, titulo, responsavel, dias, tipo").eq("modelo_id", atual.id).order("dias").order("ordem")
    : { data: [] };

  return (
    <>
      <Cabecalho
        titulo="Modelos de trilha"
        descricao="A trilha é aplicada na admissão: o modelo do cargo, se existir; senão, o padrão. Mudanças valem para os próximos onboardings."
        acoes={<Link href="/onboarding" className="btn-secundario">Voltar</Link>}
      />

      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <aside className="space-y-4">
          <nav className="cartao p-2" aria-label="Modelos">
            {lista.map((m) => (
              <Link
                key={m.id}
                href={`/onboarding/modelos?modelo=${m.id}`}
                aria-current={atual?.id === m.id ? "page" : undefined}
                className={`block rounded-md px-3 py-2 text-sm ${atual?.id === m.id ? "bg-ardosia text-white" : "hover:bg-fundo"}`}
              >
                <span className="font-medium">{m.nome}</span>
                <span className={`block text-xs ${atual?.id === m.id ? "text-nevoa" : "text-texto-2"}`}>
                  {m.padrao ? "Padrão" : (m.cargos as unknown as { nome: string } | null)?.nome ?? "Sem cargo"}
                </span>
              </Link>
            ))}
          </nav>
          <div className="cartao p-4">
            <h2 className="mb-3 text-sm font-semibold text-marinho">Novo modelo</h2>
            <FormAcao action={criarModelo} botao="Criar">
              <label className="rotulo" htmlFor="nm-nome">Nome</label>
              <input id="nm-nome" name="nome" required className="campo mb-2" placeholder="Ex.: Trilha comercial" />
              <label className="rotulo" htmlFor="nm-cargo">Para o cargo</label>
              <select id="nm-cargo" name="cargo_id" className="campo mb-2" defaultValue="">
                <option value="">— (geral)</option>
                {(cargos ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <label className="rotulo" htmlFor="nm-copiar">Copiar tarefas de</label>
              <select id="nm-copiar" name="copiar_de" className="campo" defaultValue={lista.find((m) => m.padrao)?.id ?? ""}>
                <option value="">— (começar vazio)</option>
                {lista.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </FormAcao>
          </div>
        </aside>

        {atual ? (
          <div className="space-y-5">
            <section className="cartao p-5">
              <FormAcao action={salvarModelo.bind(null, atual.id)} limparAoSalvar={false} botao="Salvar" botaoClasse="btn-secundario" key={atual.id}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="rotulo" htmlFor="m-nome">Nome do modelo</label>
                    <input id="m-nome" name="nome" defaultValue={atual.nome} className="campo" />
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="m-cargo">Aplicar automaticamente ao cargo</label>
                    <select id="m-cargo" name="cargo_id" defaultValue={atual.cargo_id ?? ""} className="campo">
                      <option value="">— (geral)</option>
                      {(cargos ?? []).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                  </div>
                </div>
              </FormAcao>
              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                {atual.padrao ? (
                  <span className="text-texto-2">Este é o modelo padrão da empresa.</span>
                ) : (
                  <>
                    <BotaoAcao action={tornarPadrao.bind(null, atual.id)} className="text-ardosia hover:underline">Tornar padrão</BotaoAcao>
                    <BotaoAcao action={excluirModelo.bind(null, atual.id)} confirmar={`Excluir o modelo "${atual.nome}"?`}>Excluir modelo</BotaoAcao>
                  </>
                )}
              </div>
            </section>

            {Object.entries(FASES_ONBOARDING).map(([fase, rotulo]) => {
              const daFase = (tarefas ?? []).filter((t) => t.fase === fase);
              return (
                <section key={fase} className="cartao">
                  <h2 className="border-b border-linha px-4 py-2.5 text-sm font-semibold text-marinho">{rotulo}</h2>
                  {daFase.length ? (
                    <ul>
                      {daFase.map((t) => (
                        <li key={t.id} className="flex flex-wrap items-center gap-3 border-b border-linha px-4 py-2.5 text-sm last:border-b-0">
                          <span className="flex-1 font-medium">
                            {t.titulo}
                            {t.tipo === "integracao" && <span className="ml-2 rounded bg-fundo px-1.5 py-0.5 text-[11px] font-normal text-texto-2">integração</span>}
                          </span>
                          <span className="text-texto-2">{RESPONSAVEIS[t.responsavel]}</span>
                          <span className="w-36 text-texto-2">{prazoTexto(t.dias)}</span>
                          <BotaoAcao action={excluirTarefaModelo.bind(null, t.id)}>Remover</BotaoAcao>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-4 py-3 text-sm text-texto-2">Sem tarefas nesta fase.</p>
                  )}
                </section>
              );
            })}

            <section className="cartao p-5">
              <h2 className="mb-4 font-semibold text-marinho">Incluir tarefa no modelo</h2>
              <FormAcao action={adicionarTarefaModelo.bind(null, atual.id)} botao="Incluir" key={`t-${atual.id}`}>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="sm:col-span-2">
                    <label className="rotulo" htmlFor="mt-titulo">Tarefa</label>
                    <input id="mt-titulo" name="titulo" required className="campo" />
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="mt-fase">Fase</label>
                    <select id="mt-fase" name="fase" className="campo">{Object.entries(FASES_ONBOARDING).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="mt-resp">Responsável</label>
                    <select id="mt-resp" name="responsavel" className="campo">{Object.entries(RESPONSAVEIS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
                  </div>
                  <div>
                    <label className="rotulo" htmlFor="mt-dias">Prazo (dias da admissão)</label>
                    <input id="mt-dias" name="dias" type="number" min={-60} max={180} required defaultValue={0} className="campo" />
                    <p className="mt-1 text-xs text-texto-2">Negativo = antes da admissão</p>
                  </div>
                  <label className="flex items-center gap-2 self-center text-sm sm:col-span-3">
                    <input type="checkbox" name="integracao" className="size-4 accent-ardosia" />
                    É o encontro de integração (conta no indicador de participação)
                  </label>
                </div>
              </FormAcao>
            </section>
          </div>
        ) : (
          <Aviso>Nenhum modelo encontrado.</Aviso>
        )}
      </div>
    </>
  );
}
