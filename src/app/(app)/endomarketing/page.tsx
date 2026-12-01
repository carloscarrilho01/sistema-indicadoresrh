import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Cake, Award, Bell } from "lucide-react";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, CartaoKpi, SeloStatus, Vazio, type Status } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { dataBR, num, pct, reais, CATEGORIAS_ACAO, STATUS_ACAO, MESES_LONGOS } from "@/lib/formato";
import { calcularEndomarketing, datasDoMes, diaDaData, type DataComemorativa } from "@/lib/indicadores/endomarketing";
import { diasEntre } from "@/lib/indicadores/turnover";
import { GraficoBarrasH } from "../graficos";
import { criarDataPropria, excluirDataPropria } from "./actions";

export const metadata: Metadata = { title: "Endomarketing" };

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function seloAcao(status: string): { s: Status; t: string } {
  if (status === "realizada") return { s: "ok", t: "Realizada" };
  if (status === "cancelada") return { s: "neutro", t: "Cancelada" };
  if (status === "em_preparacao") return { s: "atencao", t: "Em preparação" };
  return { s: "neutro", t: "Planejada" };
}

type Acao = {
  id: string; titulo: string; data: string; categoria: string; status: string; lembrete_dias: number;
  publico_alvo: number | null; participantes: number | null; orcamento_previsto: number | null; orcamento_realizado: number | null;
};

export default async function EndomarketingPage({ searchParams }: PageProps<"/endomarketing">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const hoje = new Date().toISOString().slice(0, 10);
  const mesParam = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : hoje.slice(0, 7);
  const [ano, mes] = mesParam.split("-").map(Number);
  const vista = sp.vista === "ano" || sp.vista === "lista" ? sp.vista : "mes";
  const fCat = typeof sp.categoria === "string" && sp.categoria in CATEGORIAS_ACAO ? sp.categoria : "";
  const fStatus = typeof sp.status === "string" && sp.status in STATUS_ACAO ? sp.status : "";

  const supabase = await createClient();
  const eid = ctx.empresa.id;
  const [{ data: acoesAno }, { data: datas }, { data: pessoas }, { data: sat }] = await Promise.all([
    supabase
      .from("acoes_endomarketing")
      .select("id, titulo, data, categoria, status, lembrete_dias, publico_alvo, participantes, orcamento_previsto, orcamento_realizado")
      .eq("empresa_id", eid)
      .gte("data", `${ano}-01-01`)
      .lte("data", `${ano}-12-31`)
      .order("data"),
    supabase.from("datas_comemorativas").select("id, nome, mes, dia, regra, categoria, empresa_id").order("mes").order("dia"),
    supabase.from("colaboradores").select("id, nome, data_nascimento, data_admissao").eq("empresa_id", eid).eq("status", "ativo").limit(5000),
    supabase.rpc("satisfacao_acoes", { p_empresa: eid }),
  ]);

  const todas = ((acoesAno ?? []) as Acao[]).map((a) => ({
    ...a,
    orcamento_previsto: a.orcamento_previsto === null ? null : Number(a.orcamento_previsto),
    orcamento_realizado: a.orcamento_realizado === null ? null : Number(a.orcamento_realizado),
  }));
  const acoes = todas.filter((a) => (!fCat || a.categoria === fCat) && (!fStatus || a.status === fStatus));
  const r = calcularEndomarketing(todas, (sat ?? []) as never, `${ano}-01-01`, `${ano}-12-31`, hoje);
  const lista = (datas ?? []) as DataComemorativa[];
  const satPorAcao = new Map(((sat ?? []) as { acao_id: string; respostas: number; media: number | null }[]).map((s) => [s.acao_id, s]));

  // Lembretes (RF-EM05): ações não realizadas dentro da janela de lembrete
  const lembretes = todas.filter(
    (a) => (a.status === "planejada" || a.status === "em_preparacao") && a.data >= hoje && diasEntre(hoje, a.data) <= a.lembrete_dias,
  );
  const atrasadas = todas.filter((a) => (a.status === "planejada" || a.status === "em_preparacao") && a.data < hoje);

  const mm = String(mes).padStart(2, "0");
  const doMes = acoes.filter((a) => a.data.slice(5, 7) === mm);
  const datasMes = lista.filter((d) => d.mes === mes);
  const { aniversarios, tempoDeCasa } = datasDoMes(pessoas ?? [], ano, mes);

  const navMes = (delta: number) => {
    const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  const q = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ vista, mes: mesParam, ...(fCat ? { categoria: fCat } : {}), ...(fStatus ? { status: fStatus } : {}), ...extra });
    return `/endomarketing?${p.toString()}`;
  };

  // Grade do mês (domingo a sábado)
  const primeiroDiaSemana = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
  const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const celulas: (number | null)[] = [...Array(primeiroDiaSemana).fill(null), ...Array.from({ length: diasNoMes }, (_, i) => i + 1)];
  while (celulas.length % 7) celulas.push(null);
  const iso = (d: number) => `${ano}-${mm}-${String(d).padStart(2, "0")}`;

  return (
    <>
      <Cabecalho
        titulo="Endomarketing"
        descricao={`Calendário anual de ações internas · indicadores de ${ano}`}
        acoes={ctx.podeEditar && <Link href={`/endomarketing/nova?data=${hoje}`} className="btn-primario"><Plus className="size-4" aria-hidden />Nova ação</Link>}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoKpi
          rotulo="Ações realizadas vs planejadas"
          valor={pct(r.execucao, 0)}
          detalhe={`${r.realizadas} realizada(s) de ${r.planejadas} com data até hoje`}
          status={r.execucao === null ? undefined : r.execucao >= 80 ? "ok" : r.execucao >= 60 ? "atencao" : "critico"}
          statusTexto={r.execucao === null ? undefined : r.execucao >= 80 ? "Calendário em dia" : r.execucao >= 60 ? "Atenção" : "Execução baixa"}
        />
        <CartaoKpi rotulo="Adesão média" valor={pct(r.adesaoMedia, 0)} detalhe="Participantes ÷ público-alvo" />
        <CartaoKpi
          rotulo="Satisfação média (1–5)"
          valor={num(r.satisfacaoMedia, 1)}
          detalhe={r.respostasSatisfacao ? `${r.respostasSatisfacao} respostas` : "Ações com 3+ respostas"}
        />
        <CartaoKpi
          rotulo="Orçamento realizado vs previsto"
          valor={pct(r.orcamentoUso, 0)}
          detalhe={`${reais(r.realizado)} de ${reais(r.previsto)}`}
          status={r.orcamentoUso === null ? undefined : r.orcamentoUso <= 100 ? "ok" : r.orcamentoUso <= 115 ? "atencao" : "critico"}
          statusTexto={r.orcamentoUso === null ? undefined : r.orcamentoUso <= 100 ? "Dentro do previsto" : "Acima do previsto"}
        />
        <CartaoKpi rotulo="Custo por participante" valor={reais(r.custoPorParticipante)} />
        <CartaoKpi
          rotulo="Ações atrasadas"
          valor={num(atrasadas.length, 0)}
          detalhe="Data passou e não foram marcadas como realizadas"
          status={atrasadas.length ? "critico" : "ok"}
          statusTexto={atrasadas.length ? "Atualize o status" : "Tudo atualizado"}
        />
      </div>

      {/* Navegação e filtros */}
      <div className="mt-8 mb-4 flex flex-wrap items-center gap-3">
        <div className="flex rounded-md border border-linha bg-superficie p-0.5" role="tablist" aria-label="Visualização">
          {[["mes", "Mês"], ["ano", "Ano"], ["lista", "Lista"]].map(([k, rot]) => (
            <Link key={k} href={q({ vista: k })} role="tab" aria-selected={vista === k} className={`rounded px-3 py-1.5 text-sm ${vista === k ? "bg-ardosia text-white" : "hover:bg-fundo"}`}>
              {rot}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Link href={q({ mes: vista === "mes" ? navMes(-1) : `${ano - 1}-${mm}` })} className="rounded p-1.5 hover:bg-superficie" aria-label="Anterior"><ChevronLeft className="size-5" /></Link>
          <span className="min-w-40 text-center font-semibold text-marinho capitalize">{vista === "mes" ? `${MESES_LONGOS[mes - 1]} de ${ano}` : ano}</span>
          <Link href={q({ mes: vista === "mes" ? navMes(1) : `${ano + 1}-${mm}` })} className="rounded p-1.5 hover:bg-superficie" aria-label="Próximo"><ChevronRight className="size-5" /></Link>
        </div>
        <form className="ml-auto flex flex-wrap items-center gap-2">
          <input type="hidden" name="vista" value={vista} />
          <input type="hidden" name="mes" value={mesParam} />
          <label className="sr-only" htmlFor="f-cat">Categoria</label>
          <select id="f-cat" name="categoria" defaultValue={fCat} className="campo w-auto">
            <option value="">Todas as categorias</option>
            {Object.entries(CATEGORIAS_ACAO).map(([k, rot]) => <option key={k} value={k}>{rot}</option>)}
          </select>
          <label className="sr-only" htmlFor="f-status">Status</label>
          <select id="f-status" name="status" defaultValue={fStatus} className="campo w-auto">
            <option value="">Todos os status</option>
            {Object.entries(STATUS_ACAO).map(([k, rot]) => <option key={k} value={k}>{rot}</option>)}
          </select>
          <button className="btn-secundario">Filtrar</button>
        </form>
      </div>

      {vista === "mes" && (
        <div className="grid gap-6 xl:grid-cols-[1fr_18rem]">
          <div>
            {/* Grade (tablet/desktop) */}
            <div className="cartao hidden overflow-hidden md:block">
              <div className="grid grid-cols-7 border-b border-linha bg-fundo text-center text-xs font-semibold text-texto-2 uppercase">
                {SEMANA.map((d) => <div key={d} className="py-2">{d}</div>)}
              </div>
              <div className="grid grid-cols-7">
                {celulas.map((d, i) => {
                  if (!d) return <div key={i} className="min-h-28 border-r border-b border-linha bg-fundo/50 last:border-r-0" />;
                  const dia = iso(d);
                  const acoesDia = doMes.filter((a) => a.data === dia);
                  const comem = datasMes.filter((x) => diaDaData(x, ano) === d);
                  const aniv = aniversarios.filter((x) => x.dia === d).length;
                  return (
                    <div key={i} className={`min-h-28 border-b border-linha p-1.5 ${(i + 1) % 7 ? "border-r" : ""} ${dia === hoje ? "bg-nevoa/15" : ""}`}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className={`text-xs font-semibold ${dia === hoje ? "rounded-full bg-ardosia px-1.5 text-white" : "text-texto-2"}`}>{d}</span>
                        {aniv > 0 && <span className="inline-flex items-center gap-0.5 text-[11px] text-texto-2" title={`${aniv} aniversariante(s)`}><Cake className="size-3" aria-hidden />{aniv}</span>}
                      </div>
                      {comem.map((c) => (
                        <p key={c.id} className="mb-0.5 truncate text-[11px] text-ardosia" title={c.nome}>★ {c.nome}</p>
                      ))}
                      {acoesDia.map((a) => (
                        <Link key={a.id} href={`/endomarketing/${a.id}`} title={`${a.titulo} — ${STATUS_ACAO[a.status]}`}
                          className={`mb-0.5 block truncate rounded px-1.5 py-0.5 text-[11px] font-medium ${a.status === "realizada" ? "bg-ok-bg text-ok" : a.status === "cancelada" ? "bg-fundo text-texto-2 line-through" : "bg-ardosia text-white"}`}>
                          {a.status === "realizada" ? "✓ " : ""}{a.titulo}
                        </Link>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lista (celular) */}
            <ul className="cartao divide-y divide-linha md:hidden">
              {doMes.length || datasMes.length ? (
                <>
                  {datasMes.map((c) => (
                    <li key={c.id} className="px-4 py-2.5 text-sm text-ardosia">★ {diaDaData(c, ano) ? `${diaDaData(c, ano)}/${mm}` : "Mês todo"} — {c.nome}</li>
                  ))}
                  {doMes.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <Link href={`/endomarketing/${a.id}`} className="font-medium">{dataBR(a.data).slice(0, 5)} — {a.titulo}</Link>
                      <SeloStatus status={seloAcao(a.status).s} texto={seloAcao(a.status).t} />
                    </li>
                  ))}
                </>
              ) : (
                <li className="px-4 py-6 text-center text-sm text-texto-2">Nada neste mês.</li>
              )}
            </ul>
          </div>

          <aside className="space-y-4">
            {lembretes.length > 0 && (
              <section className="cartao p-4">
                <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-marinho"><Bell className="size-4" aria-hidden />Lembretes</h2>
                <ul className="space-y-1.5 text-sm">
                  {lembretes.map((a) => (
                    <li key={a.id}>
                      <Link href={`/endomarketing/${a.id}`} className="font-medium hover:underline">{a.titulo}</Link>
                      <span className="block text-xs text-texto-2">{dataBR(a.data)} · {diasEntre(hoje, a.data) === 0 ? "hoje" : `em ${diasEntre(hoje, a.data)} dia(s)`} · {STATUS_ACAO[a.status]}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section className="cartao p-4">
              <h2 className="mb-2 text-sm font-semibold text-marinho">Datas do mês</h2>
              {datasMes.length ? (
                <ul className="space-y-1.5 text-sm">
                  {datasMes.map((c) => {
                    const dd = diaDaData(c, ano);
                    const data = `${ano}-${mm}-${String(dd ?? 1).padStart(2, "0")}`;
                    return (
                      <li key={c.id} className="flex items-start justify-between gap-2">
                        <span><span className="text-texto-2">{dd ? `${dd}/${mm}` : "mês"}</span> · {c.nome}</span>
                        {ctx.podeEditar && (
                          <Link href={`/endomarketing/nova?data=${data}&titulo=${encodeURIComponent(c.nome)}&categoria=${c.categoria}`} className="shrink-0 text-xs text-ardosia hover:underline">
                            + ação
                          </Link>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-sm text-texto-2">Nenhuma data na biblioteca.</p>}
            </section>
            <section className="cartao p-4">
              <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-marinho"><Cake className="size-4" aria-hidden />Aniversariantes ({aniversarios.length})</h2>
              {aniversarios.length ? (
                <ul className="space-y-1 text-sm">{aniversarios.map((p) => <li key={p.id}><span className="text-texto-2">{String(p.dia).padStart(2, "0")}/{mm}</span> · {p.nome}</li>)}</ul>
              ) : <p className="text-sm text-texto-2">Nenhum (cadastre a data de nascimento dos colaboradores).</p>}
            </section>
            <section className="cartao p-4">
              <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-marinho"><Award className="size-4" aria-hidden />Tempo de casa ({tempoDeCasa.length})</h2>
              {tempoDeCasa.length ? (
                <ul className="space-y-1 text-sm">{tempoDeCasa.map((p) => <li key={p.id}><span className="text-texto-2">{String(p.dia).padStart(2, "0")}/{mm}</span> · {p.nome} — {p.anos} ano(s)</li>)}</ul>
              ) : <p className="text-sm text-texto-2">Ninguém completa ano de casa neste mês.</p>}
            </section>
          </aside>
        </div>
      )}

      {vista === "ano" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {MESES_LONGOS.map((nome, i) => {
            const m = String(i + 1).padStart(2, "0");
            const am = acoes.filter((a) => a.data.slice(5, 7) === m);
            const dm = lista.filter((d) => d.mes === i + 1);
            return (
              <Link key={nome} href={q({ vista: "mes", mes: `${ano}-${m}` })} className="cartao block p-4 transition hover:border-nevoa">
                <p className="font-semibold text-marinho capitalize">{nome}</p>
                <p className="mt-1 text-sm text-texto-2">
                  {am.length} ação(ões) · {am.filter((a) => a.status === "realizada").length} realizada(s)
                </p>
                <ul className="mt-2 space-y-0.5 text-xs">
                  {am.slice(0, 4).map((a) => <li key={a.id} className="truncate">{a.status === "realizada" ? "✓" : "•"} {a.titulo}</li>)}
                  {am.length > 4 && <li className="text-texto-2">+{am.length - 4}</li>}
                </ul>
                {dm.length > 0 && <p className="mt-2 truncate text-xs text-ardosia" title={dm.map((d) => d.nome).join(", ")}>★ {dm.length} data(s) comemorativa(s)</p>}
              </Link>
            );
          })}
        </div>
      )}

      {vista === "lista" && (
        acoes.length ? (
          <div className="cartao overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Data</th><th>Ação</th><th>Categoria</th><th>Adesão</th><th>Satisfação</th><th>Custo</th><th>Status</th></tr></thead>
              <tbody>
                {acoes.map((a) => {
                  const s = satPorAcao.get(a.id);
                  return (
                    <tr key={a.id}>
                      <td>{dataBR(a.data)}</td>
                      <td className="font-medium"><Link href={`/endomarketing/${a.id}`} className="hover:underline">{a.titulo}</Link></td>
                      <td className="text-texto-2">{CATEGORIAS_ACAO[a.categoria]}</td>
                      <td>{a.publico_alvo && a.participantes !== null ? pct((a.participantes / a.publico_alvo) * 100, 0) : "—"}</td>
                      <td>{s?.media ? `${num(Number(s.media), 1)} (${s.respostas})` : s ? `${s.respostas} resp.` : "—"}</td>
                      <td>{reais(a.orcamento_realizado ?? a.orcamento_previsto)}</td>
                      <td><SeloStatus status={seloAcao(a.status).s} texto={seloAcao(a.status).t} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Vazio titulo={`Nenhuma ação em ${ano}`}>Use a biblioteca de datas no calendário mensal para começar.</Vazio>
        )
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Ações por categoria — {ano}</h2>
          <p className="mb-4 text-xs text-texto-2">Equilíbrio do calendário</p>
          {Object.keys(r.porCategoria).length ? (
            <GraficoBarrasH dados={Object.entries(r.porCategoria).map(([k, v]) => ({ rotulo: CATEGORIAS_ACAO[k], valor: v })).sort((a, b) => b.valor - a.valor)} />
          ) : <p className="text-sm text-texto-2">Nenhuma ação no ano.</p>}
        </section>

        {ctx.podeEditar && (
          <section className="cartao p-5">
            <h2 className="mb-1 font-semibold text-marinho">Datas próprias da empresa</h2>
            <p className="mb-4 text-xs text-texto-2">Aniversário da empresa, convenções, datas da categoria profissional…</p>
            <ul className="mb-4 space-y-1 text-sm">
              {lista.filter((d) => d.empresa_id).map((d) => (
                <li key={d.id} className="flex justify-between gap-2">
                  <span>{d.dia ? `${String(d.dia).padStart(2, "0")}/${String(d.mes).padStart(2, "0")}` : MESES_LONGOS[d.mes - 1]} · {d.nome}</span>
                  <BotaoAcao action={excluirDataPropria.bind(null, d.id)} confirmar={`Remover "${d.nome}"?`}>Remover</BotaoAcao>
                </li>
              ))}
              {!lista.some((d) => d.empresa_id) && <li className="text-texto-2">Nenhuma ainda.</li>}
            </ul>
            <FormAcao action={criarDataPropria} botao="Incluir data">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="rotulo" htmlFor="dp-nome">Nome</label>
                  <input id="dp-nome" name="nome" required className="campo" placeholder="Ex.: Aniversário da empresa" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="dp-dia">Dia</label>
                  <input id="dp-dia" name="dia" type="number" min={1} max={31} className="campo" placeholder="Vazio = mês" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="dp-mes">Mês</label>
                  <select id="dp-mes" name="mes" className="campo" defaultValue={mes}>
                    {MESES_LONGOS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="rotulo" htmlFor="dp-cat">Categoria</label>
                  <select id="dp-cat" name="categoria" className="campo">
                    {Object.entries(CATEGORIAS_ACAO).map(([k, rot]) => <option key={k} value={k}>{rot}</option>)}
                  </select>
                </div>
              </div>
            </FormAcao>
          </section>
        )}
      </div>
    </>
  );
}
