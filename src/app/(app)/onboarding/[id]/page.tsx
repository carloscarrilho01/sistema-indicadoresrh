import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, SeloStatus, Aviso } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { CopiarLink } from "@/components/copiar-link";
import { dataBR, FASES_ONBOARDING, RESPONSAVEIS, DIMENSOES_ONBOARDING } from "@/lib/formato";
import { diasEntre } from "@/lib/indicadores/turnover";
import { origem } from "@/lib/origem";
import { TarefaItem, type Tarefa } from "../tarefa-item";
import { adicionarTarefa, cancelarOnboarding, reativarOnboarding, excluirOnboarding, marcarPesquisaEnviada } from "../actions";

export const metadata: Metadata = { title: "Trilha de onboarding" };

export default async function OnboardingDetalhe({ params }: PageProps<"/onboarding/[id]">) {
  const { id } = await params;
  const ctx = await exigirEmpresa();
  const supabase = await createClient();

  const [{ data: ob }, { data: tarefas }, convRes, respRes] = await Promise.all([
    supabase
      .from("onboardings")
      .select("id, status, data_admissao, anonima, colaborador_id, modelos_trilha(nome), colaboradores(nome, email, gestor_nome, area_id, areas(nome), cargos(nome))")
      .eq("id", id)
      .eq("empresa_id", ctx.empresa.id)
      .maybeSingle(),
    supabase
      .from("onboarding_tarefas")
      .select("id, fase, titulo, responsavel, tipo, prazo, status, concluida_em, ordem")
      .eq("onboarding_id", id)
      .order("prazo")
      .order("ordem"),
    ctx.podeEditar
      ? supabase.from("convites_onboarding").select("id, marco, token, disponivel_em, expira_em, enviado_em, respondido_em").eq("onboarding_id", id).order("marco")
      : Promise.resolve({ data: [] }),
    ctx.podeEditar
      ? supabase.from("respostas_onboarding").select("*").eq("onboarding_id", id).order("marco")
      : Promise.resolve({ data: [] }),
  ]);
  if (!ob) notFound();

  const c = ob.colaboradores as unknown as { nome: string; email: string | null; gestor_nome: string | null; areas: { nome: string } | null; cargos: { nome: string } | null };
  const hoje = new Date().toISOString().slice(0, 10);
  const dia = diasEntre(ob.data_admissao, hoje);
  const lista = (tarefas ?? []) as (Tarefa & { fase: string })[];
  const validas = lista.filter((t) => t.status !== "nao_aplica");
  const feitas = validas.filter((t) => t.status === "concluida").length;
  const perc = validas.length ? Math.round((feitas / validas.length) * 100) : 0;
  const base = await origem();

  // Quem pode marcar cada tarefa (o banco confere de novo)
  const podeMudar = (t: Tarefa) =>
    ob.status === "em_andamento" &&
    (ctx.podeEditar || (ctx.papel === "gestor" && t.responsavel === "gestor") || (ctx.papel === "socio" && t.responsavel === "socios"));

  const convites = (convRes.data ?? []) as { id: string; marco: number; token: string; disponivel_em: string; expira_em: string; enviado_em: string | null; respondido_em: string | null }[];
  const respostas = (respRes.data ?? []) as Record<string, number | string | null>[];

  return (
    <>
      <Cabecalho
        titulo={c.nome}
        descricao={`${c.cargos?.nome ?? "Sem cargo"} · ${c.areas?.nome ?? "Sem área"} · gestor ${c.gestor_nome ?? "—"} · admissão ${dataBR(ob.data_admissao)}`}
        acoes={<Link href="/onboarding" className="btn-secundario">Voltar</Link>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">Situação</p>
          <div className="mt-2">
            <SeloStatus
              status={ob.status === "concluido" ? "ok" : ob.status === "cancelado" ? "neutro" : "neutro"}
              texto={ob.status === "concluido" ? "Concluído" : ob.status === "cancelado" ? "Cancelado" : dia < 0 ? `Começa em ${-dia} dia(s)` : `Em andamento · ${dia}º dia`}
            />
          </div>
        </div>
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">Progresso da trilha</p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-fundo" role="progressbar" aria-valuenow={perc} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso da trilha">
              <div className="h-full rounded-full bg-aco" style={{ width: `${perc}%` }} />
            </div>
            <span className="text-sm font-medium">{feitas}/{validas.length}</span>
          </div>
        </div>
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">Modelo aplicado</p>
          <p className="mt-1 font-medium text-marinho">{(ob.modelos_trilha as unknown as { nome: string } | null)?.nome ?? "—"}</p>
        </div>
      </div>

      <div className="space-y-5">
        {Object.entries(FASES_ONBOARDING).map(([fase, rotulo]) => {
          const daFase = lista.filter((t) => t.fase === fase);
          if (!daFase.length) return null;
          return (
            <section key={fase} className="cartao">
              <h2 className="border-b border-linha px-4 py-2.5 text-sm font-semibold text-marinho">{rotulo}</h2>
              <ul>
                {daFase.map((t) => <TarefaItem key={t.id} tarefa={t} podeMudar={podeMudar(t)} hoje={hoje} />)}
              </ul>
            </section>
          );
        })}
      </div>

      {ctx.podeEditar && ob.status !== "cancelado" && (
        <details className="cartao mt-5 p-5">
          <summary className="cursor-pointer font-semibold text-marinho">Adicionar tarefa só para esta pessoa</summary>
          <FormAcao action={adicionarTarefa.bind(null, ob.id)} botao="Adicionar" className="mt-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="rotulo" htmlFor="t-titulo">Tarefa</label>
                <input id="t-titulo" name="titulo" required className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="t-fase">Fase</label>
                <select id="t-fase" name="fase" className="campo">{Object.entries(FASES_ONBOARDING).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
              </div>
              <div>
                <label className="rotulo" htmlFor="t-resp">Responsável</label>
                <select id="t-resp" name="responsavel" className="campo">{Object.entries(RESPONSAVEIS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
              </div>
              <div>
                <label className="rotulo" htmlFor="t-prazo">Prazo</label>
                <input id="t-prazo" name="prazo" type="date" required defaultValue={hoje} className="campo" />
              </div>
            </div>
          </FormAcao>
        </details>
      )}

      {ctx.podeEditar && (
        <section className="cartao mt-5 p-5">
          <h2 className="mb-1 font-semibold text-marinho">Pesquisas de 30, 60 e 90 dias</h2>
          <p className="mb-4 text-sm text-texto-2">
            {ob.anonima ? "Anônimas: as notas entram nos indicadores sem ligação com o nome." : "Identificadas: o RH vê as respostas abaixo (gestores nunca veem)."}
          </p>
          <ul className="divide-y divide-linha">
            {convites.map((cv) => {
              const url = `${base}/p/o/${cv.token}`;
              const liberada = cv.disponivel_em <= hoje;
              const expirada = cv.expira_em < hoje;
              return (
                <li key={cv.id} className="flex flex-wrap items-center gap-3 py-3">
                  <p className="w-24 font-medium text-marinho">{cv.marco} dias</p>
                  {cv.respondido_em ? (
                    <SeloStatus status="ok" texto={`Respondida ${dataBR(cv.respondido_em)}`} />
                  ) : expirada ? (
                    <SeloStatus status="critico" texto="Expirada sem resposta" />
                  ) : !liberada ? (
                    <SeloStatus status="neutro" texto={`Libera em ${dataBR(cv.disponivel_em)}`} />
                  ) : cv.enviado_em ? (
                    <SeloStatus status="neutro" texto={`Enviada ${dataBR(cv.enviado_em)}`} />
                  ) : (
                    <SeloStatus status="atencao" texto="Enviar agora" />
                  )}
                  {liberada && !expirada && !cv.respondido_em && ob.status !== "cancelado" && (
                    <>
                      <CopiarLink
                        compacto
                        url={url}
                        email={c.email}
                        assunto={`Como estão seus primeiros ${cv.marco} dias? — ${ctx.empresa.nome}`}
                        mensagem={`Oi, ${c.nome.split(" ")[0]}! Você completou ${cv.marco} dias na ${ctx.empresa.nome}. Conta pra gente como está sendo? São 2 minutinhos: ${url}`}
                      />
                      {!cv.enviado_em && (
                        <BotaoAcao action={marcarPesquisaEnviada.bind(null, cv.id, ob.id)} className="text-xs font-medium text-ardosia hover:underline">
                          Marcar como enviada
                        </BotaoAcao>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          {respostas.length > 0 && (
            <div className="mt-4 space-y-4">
              {respostas.map((r) => (
                <div key={String(r.id)} className="rounded-md bg-fundo p-4 text-sm">
                  <p className="mb-2 font-medium text-marinho">Resposta de {r.marco} dias</p>
                  <div className="grid gap-1 sm:grid-cols-2">
                    {Object.entries(DIMENSOES_ONBOARDING).map(([k, rot]) => (
                      <p key={k}><span className="text-texto-2">{rot}:</span> <b>{r[`nota_${k}`]}</b>/5</p>
                    ))}
                  </div>
                  {r.comentario && <p className="mt-2"><span className="text-texto-2">O que poderia ter sido melhor:</span> {r.comentario}</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {ctx.podeEditar && (
        <div className="mt-8 flex flex-wrap gap-4 border-t border-linha pt-4">
          {ob.status === "cancelado" ? (
            <BotaoAcao action={reativarOnboarding.bind(null, ob.id)} className="text-xs text-ardosia hover:underline">Reativar onboarding</BotaoAcao>
          ) : (
            <BotaoAcao action={cancelarOnboarding.bind(null, ob.id)} confirmar="Cancelar este onboarding? (ex.: a pessoa não chegou a começar)">
              Cancelar onboarding
            </BotaoAcao>
          )}
          <BotaoAcao action={excluirOnboarding.bind(null, ob.id)} confirmar="Excluir a trilha, as tarefas e os links de pesquisa? Respostas já recebidas são mantidas nos indicadores.">
            Excluir trilha
          </BotaoAcao>
        </div>
      )}
      {ob.status === "cancelado" && <div className="mt-4"><Aviso>Onboarding cancelado — não entra nos indicadores.</Aviso></div>}
    </>
  );
}
