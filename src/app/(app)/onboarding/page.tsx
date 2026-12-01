import type { Metadata } from "next";
import Link from "next/link";
import { ListChecks, Settings2 } from "lucide-react";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, CartaoKpi, SeloStatus, Vazio, Aviso } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { CopiarLink } from "@/components/copiar-link";
import { dataBR, num, pct, mesCurto, RESPONSAVEIS, DIMENSOES_ONBOARDING } from "@/lib/formato";
import { lerPeriodo } from "@/lib/periodo";
import { origem } from "@/lib/origem";
import { calcularOnboarding, retencao90, type PesquisaOB } from "@/lib/indicadores/onboarding";
import { diasEntre } from "@/lib/indicadores/turnover";
import { GraficoBarrasH } from "../graficos";
import { iniciarOnboarding, marcarPesquisaEnviada } from "./actions";

export const metadata: Metadata = { title: "Onboarding" };

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const supabase = await createClient();
  const eid = ctx.empresa.id;
  const hoje = new Date().toISOString().slice(0, 10);

  const [{ data: obs }, { data: tarefas }, { data: pesq }, { data: colabs }, convRes, modelosRes] = await Promise.all([
    supabase
      .from("onboardings")
      .select("id, status, data_admissao, colaborador_id, colaboradores(nome, email, area_id, areas(nome), cargos(nome))")
      .eq("empresa_id", eid)
      .order("data_admissao", { ascending: false })
      .limit(1000),
    supabase.from("onboarding_tarefas").select("onboarding_id, responsavel, tipo, prazo, status, concluida_em").eq("empresa_id", eid).limit(20000),
    supabase.rpc("indicadores_pesquisa_onboarding", { p_empresa: eid, p_inicio: periodo.inicio, p_fim: periodo.fim, p_area: ctx.areaGestor }),
    supabase.from("colaboradores").select("id, nome, status, data_admissao, data_desligamento").eq("empresa_id", eid).limit(5000),
    ctx.podeEditar
      ? supabase.from("convites_onboarding").select("id, onboarding_id, marco, token, disponivel_em, expira_em, enviado_em, respondido_em").eq("empresa_id", eid).is("respondido_em", null).lte("disponivel_em", hoje).gte("expira_em", hoje)
      : Promise.resolve({ data: [] }),
    ctx.podeEditar ? supabase.from("modelos_trilha").select("id, nome, padrao").eq("empresa_id", eid).order("nome") : Promise.resolve({ data: [] }),
  ]);

  type Ob = { id: string; status: string; data_admissao: string; colaborador_id: string; colaboradores: { nome: string; email: string | null; area_id: string | null; areas: { nome: string } | null; cargos: { nome: string } | null } };
  const lista = (obs ?? []) as unknown as Ob[];
  const r = calcularOnboarding(lista, tarefas ?? [], periodo.inicio, periodo.fim, hoje);
  const ret = retencao90(colabs ?? [], periodo.inicio, periodo.fim, hoje);
  const pesquisa = (pesq ?? {}) as Partial<PesquisaOB>;

  // Progresso por onboarding
  const prog = new Map<string, { total: number; feitas: number; atrasadas: number }>();
  (tarefas ?? []).forEach((t) => {
    const p = prog.get(t.onboarding_id) ?? { total: 0, feitas: 0, atrasadas: 0 };
    if (t.status !== "nao_aplica") p.total++;
    if (t.status === "concluida") p.feitas++;
    if (t.status === "pendente" && t.prazo < hoje) p.atrasadas++;
    prog.set(t.onboarding_id, p);
  });

  const emAndamento = lista.filter((o) => o.status === "em_andamento");
  const comOnboarding = new Set(lista.map((o) => o.colaborador_id));
  const semOnboarding = (colabs ?? []).filter((c) => c.status === "ativo" && !comOnboarding.has(c.id) && diasEntre(c.data_admissao, hoje) <= 120);
  const porId = new Map(lista.map((o) => [o.id, o]));
  const paraEnviar = ((convRes.data ?? []) as { id: string; onboarding_id: string; marco: number; token: string; enviado_em: string | null; expira_em: string }[])
    .filter((c) => porId.get(c.onboarding_id)?.status !== "cancelado");
  const base = await origem();

  const satisfacao = (m: "30" | "60" | "90") => pesquisa[m];

  return (
    <>
      <Cabecalho
        titulo="Onboarding"
        descricao={`Indicadores de ${mesCurto(periodo.inicio)} a ${mesCurto(periodo.meses[periodo.meses.length - 1])} (por data de admissão)`}
        acoes={
          <>
            <Link href="/onboarding/pendencias" className="btn-secundario"><ListChecks className="size-4" aria-hidden />Minhas pendências</Link>
            {ctx.podeEditar && <Link href="/onboarding/modelos" className="btn-secundario"><Settings2 className="size-4" aria-hidden />Modelos de trilha</Link>}
          </>
        }
      />

      <form className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="rotulo" htmlFor="de">De</label>
          <input id="de" name="de" type="month" defaultValue={periodo.de} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="ate">Até</label>
          <input id="ate" name="ate" type="month" defaultValue={periodo.ate} className="campo" />
        </div>
        <button className="btn-secundario">Aplicar</button>
      </form>

      {r.totalAtrasadas > 0 && (
        <div className="mb-6">
          <Aviso tipo="erro">
            {r.totalAtrasadas} tarefa(s) de onboarding atrasada(s):{" "}
            {Object.entries(r.atrasadasPorResponsavel).map(([k, v]) => `${RESPONSAVEIS[k]} ${v}`).join(" · ")}.{" "}
            <Link href="/onboarding/pendencias" className="font-medium underline">Ver pendências</Link>
          </Aviso>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoKpi rotulo="Onboardings em andamento" valor={num(r.emAndamento, 0)} />
        <CartaoKpi
          rotulo="Tarefas concluídas no prazo"
          valor={pct(r.noPrazo, 0)}
          detalhe={`${r.tarefasVencidas} tarefa(s) já vencidas no período`}
          status={r.noPrazo === null ? undefined : r.noPrazo >= 85 ? "ok" : r.noPrazo >= 70 ? "atencao" : "critico"}
          statusTexto={r.noPrazo === null ? undefined : r.noPrazo >= 85 ? "Processo em dia" : r.noPrazo >= 70 ? "Atenção" : "Processo travando"}
        />
        <CartaoKpi
          rotulo="Participação na integração"
          valor={pct(r.participacaoIntegracao, 0)}
          detalhe={r.admitidosComIntegracao ? `${r.admitidosComIntegracao} admitido(s) com encontro previsto` : "Nenhum encontro previsto ainda"}
        />
        {(["30", "60", "90"] as const).map((m) => {
          const s = satisfacao(m);
          return (
            <CartaoKpi
              key={m}
              rotulo={`Satisfação ${m} dias (1–5)`}
              valor={s?.suficiente ? num(s.media, 1) : "—"}
              detalhe={s?.suficiente ? `${s.respostas} respostas` : `${s?.respostas ?? 0} resposta(s) — mínimo 3 para exibir`}
              status={s?.suficiente ? (s.media! >= 4 ? "ok" : s.media! >= 3 ? "atencao" : "critico") : undefined}
              statusTexto={s?.suficiente ? (s.media! >= 4 ? "Boa experiência" : s.media! >= 3 ? "Atenção" : "Crítico") : undefined}
            />
          );
        })}
        <CartaoKpi
          rotulo="Retenção 90 dias"
          valor={pct(ret.taxa, 0)}
          detalhe={ret.avaliados ? `${ret.avaliados} admitido(s) com 90+ dias` : "Sem admitidos com 90+ dias no período"}
          status={ret.taxa === null ? undefined : ret.taxa >= 90 ? "ok" : ret.taxa >= 75 ? "atencao" : "critico"}
          statusTexto={ret.taxa === null ? undefined : ret.taxa >= 90 ? "Integração funcionando" : ret.taxa >= 75 ? "Atenção" : "Crítico"}
        />
        <CartaoKpi
          rotulo="Tarefas atrasadas hoje"
          valor={num(r.totalAtrasadas, 0)}
          detalhe={Object.entries(r.atrasadasPorResponsavel).map(([k, v]) => `${RESPONSAVEIS[k]}: ${v}`).join(" · ") || "Nenhuma"}
          href="/onboarding/pendencias"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Tarefas atrasadas por responsável</h2>
          <p className="mb-4 text-xs text-texto-2">Onde o processo trava</p>
          {r.totalAtrasadas ? (
            <GraficoBarrasH
              dados={Object.entries(r.atrasadasPorResponsavel).map(([k, v]) => ({ rotulo: RESPONSAVEIS[k], valor: v })).sort((a, b) => b.valor - a.valor)}
            />
          ) : (
            <p className="text-sm text-texto-2">Nenhuma tarefa atrasada.</p>
          )}
        </section>
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Notas por dimensão — pesquisa de 90 dias</h2>
          <p className="mb-4 text-xs text-texto-2">Escala de 1 a 5</p>
          {(() => {
            const m = ["90", "60", "30"].map((k) => [k, pesquisa[k as "30"]] as const).find(([, v]) => v?.suficiente);
            if (!m) return <p className="text-sm text-texto-2">Os resultados aparecem a partir de 3 respostas por marco, para proteger a identidade de quem respondeu.</p>;
            return (
              <>
                {m[0] !== "90" && <p className="mb-2 text-xs text-texto-2">Ainda sem 3 respostas de 90 dias — exibindo o marco de {m[0]} dias.</p>}
                <GraficoBarrasH
                  maximo={5}
                  casas={1}
                  dados={Object.entries(DIMENSOES_ONBOARDING).map(([k, rot]) => ({ rotulo: rot, valor: Number(m[1]!.notas![k]) })).sort((a, b) => a.valor - b.valor)}
                />
              </>
            );
          })()}
        </section>
      </div>

      {ctx.podeEditar && paraEnviar.length > 0 && (
        <section className="cartao mt-6 p-5">
          <h2 className="mb-1 font-semibold text-marinho">Pesquisas para enviar</h2>
          <p className="mb-4 text-sm text-texto-2">Liberadas na data do marco (30, 60 ou 90 dias da admissão). Envie e marque como enviada.</p>
          <ul className="divide-y divide-linha">
            {paraEnviar.map((c) => {
              const o = porId.get(c.onboarding_id)!;
              const primeiro = o.colaboradores.nome.split(" ")[0];
              const url = `${base}/p/o/${c.token}`;
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-48 flex-1">
                    <p className="font-medium text-marinho">{o.colaboradores.nome}</p>
                    <p className="text-xs text-texto-2">Pesquisa de {c.marco} dias · válida até {dataBR(c.expira_em)}</p>
                  </div>
                  {c.enviado_em ? (
                    <SeloStatus status="neutro" texto={`Enviada ${dataBR(c.enviado_em)} · aguardando`} />
                  ) : (
                    <SeloStatus status="atencao" texto="Enviar hoje" />
                  )}
                  <CopiarLink
                    compacto
                    url={url}
                    email={o.colaboradores.email}
                    assunto={`Como estão seus primeiros ${c.marco} dias? — ${ctx.empresa.nome}`}
                    mensagem={`Oi, ${primeiro}! Você completou ${c.marco} dias na ${ctx.empresa.nome}. Conta pra gente como está sendo? São 2 minutinhos: ${url}`}
                  />
                  {!c.enviado_em && (
                    <BotaoAcao action={marcarPesquisaEnviada.bind(null, c.id, c.onboarding_id)} className="text-xs font-medium text-ardosia hover:underline">
                      Marcar como enviada
                    </BotaoAcao>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h2 className="mb-3 font-semibold text-marinho">Em andamento</h2>
        {!emAndamento.length ? (
          <Vazio titulo="Nenhum onboarding em andamento">
            Quem for contratado pelo R&S entra aqui automaticamente.{ctx.podeEditar && " Você também pode iniciar manualmente abaixo."}
          </Vazio>
        ) : (
          <div className="cartao overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Colaborador</th><th>Área</th><th>Admissão</th><th>Dia</th><th>Progresso</th><th>Situação</th></tr></thead>
              <tbody>
                {emAndamento.map((o) => {
                  const p = prog.get(o.id) ?? { total: 0, feitas: 0, atrasadas: 0 };
                  const perc = p.total ? Math.round((p.feitas / p.total) * 100) : 0;
                  const dia = diasEntre(o.data_admissao, hoje);
                  return (
                    <tr key={o.id}>
                      <td className="font-medium"><Link href={`/onboarding/${o.id}`} className="hover:underline">{o.colaboradores.nome}</Link></td>
                      <td className="text-texto-2">{o.colaboradores.areas?.nome ?? "—"}</td>
                      <td>{dataBR(o.data_admissao)}</td>
                      <td className="text-texto-2">{dia < 0 ? `começa em ${-dia}d` : `${dia}º`}</td>
                      <td className="min-w-40">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-fundo" role="progressbar" aria-valuenow={perc} aria-valuemin={0} aria-valuemax={100} aria-label={`Progresso de ${o.colaboradores.nome}`}>
                            <div className="h-full rounded-full bg-aco" style={{ width: `${perc}%` }} />
                          </div>
                          <span className="w-16 text-xs text-texto-2">{p.feitas}/{p.total}</span>
                        </div>
                      </td>
                      <td>{p.atrasadas ? <SeloStatus status="critico" texto={`${p.atrasadas} atrasada(s)`} /> : <SeloStatus status="ok" texto="Em dia" />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {ctx.podeEditar && (
        <section className="cartao mt-6 p-5">
          <h2 className="mb-1 font-semibold text-marinho">Iniciar onboarding manualmente</h2>
          <p className="mb-4 text-sm text-texto-2">Para quem não veio pelo R&S. Aparecem colaboradores ativos admitidos nos últimos 120 dias e ainda sem trilha.</p>
          {semOnboarding.length ? (
            <FormAcao action={iniciarOnboarding} botao="Iniciar trilha" limparAoSalvar={false}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="rotulo" htmlFor="colaborador_id">Colaborador</label>
                  <select id="colaborador_id" name="colaborador_id" required defaultValue="" className="campo">
                    <option value="" disabled>Selecione…</option>
                    {semOnboarding.map((c) => <option key={c.id} value={c.id}>{c.nome} — admissão {dataBR(c.data_admissao)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="rotulo" htmlFor="modelo_id">Modelo de trilha</label>
                  <select id="modelo_id" name="modelo_id" defaultValue="" className="campo">
                    <option value="">Automático (do cargo ou padrão)</option>
                    {(modelosRes.data ?? []).map((m) => <option key={m.id} value={m.id}>{m.nome}{m.padrao ? " (padrão)" : ""}</option>)}
                  </select>
                </div>
              </div>
            </FormAcao>
          ) : (
            <p className="text-sm text-texto-2">Todos os admitidos recentes já têm trilha.</p>
          )}
        </section>
      )}

      {lista.some((o) => o.status !== "em_andamento") && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-medium text-ardosia">Concluídos e cancelados ({lista.filter((o) => o.status !== "em_andamento").length})</summary>
          <ul className="cartao mt-2 divide-y divide-linha">
            {lista.filter((o) => o.status !== "em_andamento").map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <Link href={`/onboarding/${o.id}`} className="font-medium hover:underline">{o.colaboradores.nome}</Link>
                <span className="text-texto-2">{o.status === "concluido" ? "Concluído" : "Cancelado"} · admissão {dataBR(o.data_admissao)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
