import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, CartaoKpi, SeloStatus, Vazio, type Status } from "@/components/ui";
import { dataBR, num, pct, reais, mesCurto, ORIGENS, STATUS_VAGA } from "@/lib/formato";
import { lerPeriodo } from "@/lib/periodo";
import { calcularRS } from "@/lib/indicadores/rs";
import { diasEntre } from "@/lib/indicadores/turnover";
import { GraficoBarrasH } from "../graficos";

export const metadata: Metadata = { title: "R&S — vagas" };

const ABERTAS = ["aberta", "em_andamento"];

function seloVaga(v: { status: string; prazo: string | null }, hoje: string): { status: Status; texto: string } {
  if (v.status === "fechada") return { status: "ok", texto: "Fechada" };
  if (v.status === "cancelada") return { status: "neutro", texto: "Cancelada" };
  if (v.status === "pausada") return { status: "neutro", texto: "Pausada" };
  if (v.prazo && v.prazo < hoje) return { status: "critico", texto: "Fora do prazo" };
  if (v.prazo && diasEntre(hoje, v.prazo) <= 7) return { status: "atencao", texto: "Prazo em 7 dias" };
  return { status: "neutro", texto: STATUS_VAGA[v.status] };
}

export default async function VagasPage({ searchParams }: PageProps<"/vagas">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const periodo = lerPeriodo(sp);
  const filtro = typeof sp.status === "string" ? sp.status : "abertas";
  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: vagas }, { data: cands }, { data: etapas }] = await Promise.all([
    supabase
      .from("vagas")
      .select("id, titulo, status, data_abertura, prazo, data_fechamento, custo, quantidade, gestor_nome, areas(nome)")
      .eq("empresa_id", eid)
      .order("data_abertura", { ascending: false })
      .limit(1000),
    supabase
      .from("candidatos")
      .select("vaga_id, origem, ordem_max, situacao, data_contratacao, colaborador_id, colaboradores(id, data_admissao, data_desligamento)")
      .eq("empresa_id", eid)
      .limit(10000),
    supabase.from("etapas_funil").select("id, nome, ordem, tipo").eq("empresa_id", eid).order("ordem"),
  ]);

  const hoje = new Date().toISOString().slice(0, 10);
  type Col = { id: string; data_admissao: string; data_desligamento: string | null };
  const colabs = (cands ?? []).flatMap((c) => {
    const col = c.colaboradores as unknown as Col | null;
    return col ? [col] : [];
  });
  const r = calcularRS(
    (vagas ?? []).map((v) => ({ ...v, custo: v.custo === null ? null : Number(v.custo) })),
    cands ?? [],
    etapas ?? [],
    colabs,
    periodo.inicio,
    periodo.fim,
    hoje,
  );

  const lista = (vagas ?? []).filter((v) => (filtro === "abertas" ? ABERTAS.includes(v.status) || v.status === "pausada" : filtro === "todas" ? true : v.status === filtro));
  const contagem = new Map<string, { total: number; contratados: number }>();
  (cands ?? []).forEach((c) => {
    const x = contagem.get(c.vaga_id) ?? { total: 0, contratados: 0 };
    x.total++;
    if (c.situacao === "contratado") x.contratados++;
    contagem.set(c.vaga_id, x);
  });

  return (
    <>
      <Cabecalho
        titulo="R&S — vagas"
        descricao={`Indicadores de ${mesCurto(periodo.inicio)} a ${mesCurto(periodo.meses[periodo.meses.length - 1])}`}
        acoes={ctx.podeEditar && <Link href="/vagas/nova" className="btn-primario"><Plus className="size-4" aria-hidden />Abrir vaga</Link>}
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
        <input type="hidden" name="status" value={filtro} />
        <button className="btn-secundario">Aplicar</button>
      </form>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CartaoKpi
          rotulo="Vagas abertas"
          valor={num(r.vagasAbertas, 0)}
          detalhe={`${r.fechadasNoPeriodo} fechada(s) no período`}
          status={r.vagasForaSla ? "critico" : r.vagasAbertas ? "ok" : undefined}
          statusTexto={r.vagasForaSla ? `${r.vagasForaSla} fora do prazo` : r.vagasAbertas ? "Todas no prazo" : undefined}
        />
        <CartaoKpi
          rotulo="Tempo médio de fechamento"
          valor={r.tempoMedioFechamento === null ? "—" : `${num(r.tempoMedioFechamento, 0)} dias`}
          detalhe={`Dentro do SLA: ${pct(r.dentroSla, 0)}`}
        />
        <CartaoKpi
          rotulo="Taxa de aceite de proposta"
          valor={pct(r.taxaAceite, 0)}
          detalhe={`${r.propostasAceitas} de ${r.propostasFeitas} proposta(s)`}
        />
        <CartaoKpi
          rotulo="Retenção 90 dias"
          valor={pct(r.retencao90, 0)}
          detalhe={r.contratadosAvaliaveis90 ? `${r.contratadosAvaliaveis90} contratado(s) com 90+ dias` : "Sem contratados com 90+ dias no período"}
          status={r.retencao90 === null ? undefined : r.retencao90 >= 90 ? "ok" : r.retencao90 >= 75 ? "atencao" : "critico"}
          statusTexto={r.retencao90 === null ? undefined : r.retencao90 >= 90 ? "Boa contratação" : r.retencao90 >= 75 ? "Atenção" : "Crítico"}
        />
        <CartaoKpi rotulo="Candidatos por vaga" valor={num(r.candidatosPorVaga, 1)} />
        <CartaoKpi rotulo="Contratações no período" valor={num(r.contratacoes, 0)} />
        <CartaoKpi
          rotulo="Fonte que mais contrata"
          valor={r.fonteQueMaisContrata ? ORIGENS[r.fonteQueMaisContrata] : "—"}
          detalhe={r.fonteQueMaisContrata ? `${r.contratadosPorOrigem[r.fonteQueMaisContrata]} contratação(ões)` : undefined}
        />
        <CartaoKpi rotulo="Custo por contratação" valor={reais(r.custoPorContratacao)} detalhe="Custos lançados nas vagas fechadas" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Conversão por etapa</h2>
          <p className="mb-4 text-xs text-texto-2">% dos candidatos que chegaram à etapa e avançaram — onde o funil perde mais gente</p>
          {r.conversao.some((c) => c.entraram) ? (
            <>
              <GraficoBarrasH maximo={100} sufixo="%" dados={r.conversao.map((c) => ({ rotulo: c.etapa, valor: Math.round(c.taxa ?? 0) }))} />
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-ardosia">Ver tabela</summary>
                <table className="tabela mt-2">
                  <thead><tr><th>Etapa</th><th>Entraram</th><th>Avançaram</th><th>Conversão</th></tr></thead>
                  <tbody>{r.conversao.map((c) => <tr key={c.etapa}><td>{c.etapa}</td><td>{c.entraram}</td><td>{c.avancaram}</td><td>{pct(c.taxa, 0)}</td></tr>)}</tbody>
                </table>
              </details>
            </>
          ) : (
            <p className="text-sm text-texto-2">Ainda não há candidatos no período.</p>
          )}
        </section>
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Contratações por origem</h2>
          <p className="mb-4 text-xs text-texto-2">Onde investir divulgação</p>
          {Object.keys(r.contratadosPorOrigem).length ? (
            <GraficoBarrasH
              dados={Object.entries(r.contratadosPorOrigem).map(([k, v]) => ({ rotulo: ORIGENS[k] ?? k, valor: v })).sort((a, b) => b.valor - a.valor)}
            />
          ) : (
            <p className="text-sm text-texto-2">Nenhuma contratação no período.</p>
          )}
        </section>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 font-semibold text-marinho">Vagas</h2>
          {[["abertas", "Em aberto"], ["fechada", "Fechadas"], ["cancelada", "Canceladas"], ["todas", "Todas"]].map(([k, r]) => (
            <Link
              key={k}
              href={{ pathname: "/vagas", query: { de: periodo.de, ate: periodo.ate, status: k } }}
              aria-current={filtro === k ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${filtro === k ? "border-ardosia bg-ardosia text-white" : "border-linha bg-superficie hover:border-nevoa"}`}
            >
              {r}
            </Link>
          ))}
        </div>
        {!lista.length ? (
          <Vazio titulo="Nenhuma vaga aqui">{ctx.podeEditar && "Abra uma vaga para começar a acompanhar o funil."}</Vazio>
        ) : (
          <div className="cartao overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Vaga</th><th>Área</th><th>Abertura</th><th>Prazo</th><th>Candidatos</th><th>Situação</th></tr></thead>
              <tbody>
                {lista.map((v) => {
                  const s = seloVaga(v, hoje);
                  const c = contagem.get(v.id);
                  return (
                    <tr key={v.id}>
                      <td className="font-medium"><Link href={`/vagas/${v.id}`} className="hover:underline">{v.titulo}</Link></td>
                      <td className="text-texto-2">{(v.areas as unknown as { nome: string } | null)?.nome ?? "—"}</td>
                      <td>{dataBR(v.data_abertura)}</td>
                      <td>{dataBR(v.prazo)}</td>
                      <td>{c?.total ?? 0}{c?.contratados ? ` · ${c.contratados}/${v.quantidade} contratado(s)` : ""}</td>
                      <td><SeloStatus status={s.status} texto={s.texto} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
