import type { Metadata } from "next";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { SeloStatus, type Status } from "@/components/ui";
import { carregarConsolidado, type Consolidado } from "@/lib/indicadores/consolidado";
import { listaMeses, ultimoDia } from "@/lib/indicadores/turnover";
import { mesesAntes, mesHoje } from "@/lib/periodo";
import { avaliar } from "@/lib/metas";
import {
  pct, num, reais, mesCurto, dataBR, MESES_LONGOS, MOTIVOS_SAIDA, DIMENSOES, DIMENSOES_ONBOARDING, ORIGENS, RESPONSAVEIS,
} from "@/lib/formato";
import { GraficoTurnover, GraficoBarrasH } from "../(app)/graficos";
import { BarraRelatorio } from "./barra";
import "./relatorio.css";

export const metadata: Metadata = { title: "Relatório mensal" };

function Kpi({ rotulo, valor, detalhe, s }: { rotulo: string; valor: string; detalhe?: string; s?: { status: Status; texto: string } }) {
  return (
    <div className="rounded-md border border-linha p-3">
      <p className="text-[10px] font-semibold tracking-wide text-texto-2 uppercase">{rotulo}</p>
      <p className="mt-1 text-2xl font-semibold text-marinho">{valor}</p>
      {detalhe && <p className="mt-0.5 text-[11px] text-texto-2">{detalhe}</p>}
      {s && <div className="mt-1.5"><SeloStatus status={s.status} texto={s.texto} /></div>}
    </div>
  );
}

function Pagina({ titulo, n, children }: { titulo: string; n: number; children: React.ReactNode }) {
  return (
    <section className="pagina">
      <header className="mb-5 flex items-end justify-between border-b-2 border-marinho pb-2">
        <h2 className="text-xl font-semibold text-marinho">{titulo}</h2>
        <span className="text-xs text-texto-2">{n}</span>
      </header>
      {children}
    </section>
  );
}

/** Frases automáticas do resumo executivo. */
function destaques(m: Consolidado, d: Consolidado, mes: string) {
  const out: string[] = [];
  const t = m.turnover.meses[0];
  const ant = d.turnover.meses.at(-2);
  if (t.turnover !== null) {
    let f = `Turnover de ${pct(t.turnover)} em ${mesCurto(mes)}`;
    if (ant?.turnover != null) f += ` (${t.turnover > ant.turnover ? "alta" : t.turnover < ant.turnover ? "queda" : "estável"} frente a ${pct(ant.turnover)} no mês anterior)`;
    if (m.metas.turnover !== null) f += t.turnover <= m.metas.turnover ? `, dentro da meta de ${pct(m.metas.turnover)}.` : `, acima da meta de ${pct(m.metas.turnover)}.`;
    out.push(f.endsWith(".") ? f : `${f}.`);
  }
  if (m.turnover.desligamentos) out.push(`${m.turnover.desligamentos} desligamento(s) e ${m.turnover.admissoes} admissão(ões) no mês; ${m.turnover.saidasPrecoces} saída(s) com menos de 90 dias de casa.`);
  if (d.pesquisa.suficiente && d.pesquisa.motivos) {
    const [mot, n] = Object.entries(d.pesquisa.motivos).sort((a, b) => b[1] - a[1])[0];
    out.push(`Nos últimos 12 meses, o principal motivo de saída declarado foi "${MOTIVOS_SAIDA[mot] ?? mot}" (${n} de ${d.pesquisa.respostas} respostas).`);
  }
  if (m.rs.vagasAbertas) out.push(`${m.rs.vagasAbertas} vaga(s) em aberto${m.vagasForaSla.length ? `, ${m.vagasForaSla.length} fora do prazo combinado` : ", todas dentro do prazo"}.`);
  if (m.rs.fechadasNoPeriodo) out.push(`${m.rs.fechadasNoPeriodo} vaga(s) fechada(s) no mês, em média em ${num(m.rs.tempoMedioFechamento, 0)} dias.`);
  if (m.onboarding.totalAtrasadas) out.push(`${m.onboarding.totalAtrasadas} tarefa(s) de onboarding atrasada(s), principalmente de ${RESPONSAVEIS[Object.entries(m.onboarding.atrasadasPorResponsavel).sort((a, b) => b[1] - a[1])[0][0]]}.`);
  if (m.endomarketing.planejadas) out.push(`${m.endomarketing.realizadas} de ${m.endomarketing.planejadas} ação(ões) de endomarketing realizadas no mês${m.endomarketing.adesaoMedia !== null ? `, com adesão média de ${pct(m.endomarketing.adesaoMedia, 0)}` : ""}.`);
  return out;
}

export default async function RelatorioPage({ searchParams }: PageProps<"/relatorio">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : mesHoje();
  const area = ctx.areaGestor ?? (typeof sp.area === "string" && sp.area ? sp.area : null);
  const supabase = await createClient();

  const base = {
    empresaId: ctx.empresa.id,
    metaTurnover: ctx.empresa.meta_turnover !== null ? Number(ctx.empresa.meta_turnover) : null,
    podeEditar: ctx.podeEditar,
    area,
  };
  const meses12 = listaMeses(`${mesesAntes(mes, 11)}-01`, `${mes}-01`);
  // Mês do relatório + janela de 12 meses (tendência e pesquisas com volume suficiente)
  const [m, d] = await Promise.all([
    carregarConsolidado(supabase, { ...base, meses: [`${mes}-01`], inicio: `${mes}-01`, fim: ultimoDia(`${mes}-01`) }),
    carregarConsolidado(supabase, { ...base, meses: meses12, inicio: meses12[0], fim: ultimoDia(`${mes}-01`) }),
  ]);

  const [ano, mm] = mes.split("-").map(Number);
  const nomeArea = area ? m.areas.find((a) => a.id === area)?.nome : null;
  const t = m.turnover.meses[0];
  const textos = destaques(m, d, `${mes}-01`);

  return (
    <div className="relatorio min-h-screen bg-fundo">
      <BarraRelatorio mes={mes} area={area} />

      {/* Capa */}
      <section className="pagina capa relative overflow-hidden bg-marinho text-white">
        <div aria-hidden className="absolute -top-24 -right-24 size-80 rounded-full bg-ardosia" />
        <div aria-hidden className="absolute -bottom-32 -left-20 size-96 rounded-full bg-ardosia/70" />
        <div className="relative flex h-full flex-col justify-between">
          <p className="text-sm tracking-widest text-nevoa uppercase">talent.rh</p>
          <div>
            <p className="mb-3 text-sm text-nevoa">Relatório mensal de indicadores de RH</p>
            <h1 className="font-serif text-6xl leading-tight font-semibold">{ctx.empresa.nome}</h1>
            <p className="mt-4 font-serif text-3xl capitalize">{MESES_LONGOS[mm - 1]} de {ano}</p>
            {nomeArea && <p className="mt-2 text-nevoa">Recorte: {nomeArea}</p>}
          </div>
          <p className="text-xs text-nevoa">
            Gerado em {dataBR(m.hoje)} · Pesquisas exibidas apenas com 3 ou mais respostas (LGPD) · Documento confidencial
          </p>
        </div>
      </section>

      <Pagina titulo="Resumo executivo" n={2}>
        <div className="grid grid-cols-3 gap-3">
          <Kpi rotulo="Vagas abertas" valor={num(m.rs.vagasAbertas, 0)} detalhe={`${m.vagasForaSla.length} fora do prazo`}
            s={m.rs.vagasAbertas ? { status: m.vagasForaSla.length ? "critico" : "ok", texto: m.vagasForaSla.length ? "Há vagas atrasadas" : "Todas no prazo" } : undefined} />
          <Kpi rotulo="Tempo médio de fechamento" valor={m.rs.tempoMedioFechamento === null ? "—" : `${num(m.rs.tempoMedioFechamento, 0)} dias`}
            detalhe={`${m.rs.fechadasNoPeriodo} vaga(s) fechada(s) no mês`} s={avaliar(m.rs.tempoMedioFechamento, m.metas.tempo_fechamento, "menor")} />
          <Kpi rotulo={`Turnover — ${mesCurto(`${mes}-01`)}`} valor={pct(t.turnover)} detalhe={`voluntário ${pct(t.turnoverVoluntario)}`}
            s={avaliar(t.turnover, m.metas.turnover, "menor")} />
          <Kpi rotulo="Retenção 90 dias (12 meses)" valor={pct(d.rs.retencao90, 0)} detalhe={`${d.rs.contratadosAvaliaveis90} contratado(s) avaliados`}
            s={avaliar(d.rs.retencao90, m.metas.retencao90, "maior")} />
          <Kpi rotulo="Satisfação do onboarding (12 meses)" valor={d.satisfacaoOb === null ? "—" : num(d.satisfacaoOb, 1)} detalhe={`${d.respostasOb} resposta(s), escala 1–5`}
            s={avaliar(d.satisfacaoOb, m.metas.satisfacao_onboarding, "maior", 0.3)} />
          <Kpi rotulo="Ações realizadas no mês" valor={pct(m.endomarketing.execucao, 0)} detalhe={`${m.endomarketing.realizadas} de ${m.endomarketing.planejadas}`}
            s={avaliar(m.endomarketing.execucao, m.metas.execucao_endomarketing, "maior")} />
        </div>

        <h3 className="mt-6 mb-2 font-semibold text-marinho">Destaques do mês</h3>
        {textos.length ? (
          <ul className="list-disc space-y-1.5 pl-5 text-sm">{textos.map((x) => <li key={x}>{x}</li>)}</ul>
        ) : <p className="text-sm text-texto-2">Sem movimentações registradas no mês.</p>}

        {(m.areasAcima.length > 0 || m.vagasForaSla.length > 0 || m.onboarding.totalAtrasadas > 0) && (
          <>
            <h3 className="mt-6 mb-2 font-semibold text-marinho">Pontos de atenção</h3>
            <ul className="space-y-1.5 text-sm">
              {m.areasAcima.map((a) => <li key={a.id}><SeloStatus status="critico" texto="Turnover" /> {a.nome}: {pct(a.to)} — acima da meta</li>)}
              {m.vagasForaSla.slice(0, 6).map((v) => <li key={v.id}><SeloStatus status="critico" texto="SLA" /> Vaga {v.titulo} — prazo {dataBR(v.prazo)}</li>)}
              {m.onboarding.totalAtrasadas > 0 && <li><SeloStatus status="atencao" texto="Onboarding" /> {m.onboarding.totalAtrasadas} tarefa(s) atrasada(s)</li>}
            </ul>
          </>
        )}
      </Pagina>

      <Pagina titulo="Retenção — rotatividade e desligamentos" n={3}>
        <h3 className="mb-1 text-sm font-semibold text-marinho">Turnover mensal — últimos 12 meses</h3>
        <GraficoTurnover
          meta={m.metas.turnover}
          dados={d.turnover.meses.map((x) => ({ mes: mesCurto(x.mes), turnover: x.turnover === null ? null : Number(x.turnover.toFixed(2)), admissoes: x.admissoes, desligamentos: x.desligamentos, headcount: x.headcount }))}
        />
        <div className="mt-4 grid grid-cols-4 gap-3">
          <Kpi rotulo="Turnover médio (12m)" valor={pct(d.turnover.turnoverMedio)} />
          <Kpi rotulo="Turnover precoce (12m)" valor={pct(d.turnover.turnoverPrecoce)} />
          <Kpi rotulo="eNPS de saída (12m)" valor={d.pesquisa.suficiente ? num(d.pesquisa.enps, 0) : "—"} detalhe={`${d.pesquisa.respostas} resposta(s)`} />
          <Kpi rotulo="Tempo médio de casa na saída" valor={d.turnover.tempoMedioCasaMeses === null ? "—" : `${num(d.turnover.tempoMedioCasaMeses, 0)} meses`} />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-6">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-marinho">Motivos de saída (12 meses)</h3>
            {d.pesquisa.suficiente && d.pesquisa.motivos ? (
              <GraficoBarrasH dados={Object.entries(d.pesquisa.motivos).map(([k, v]) => ({ rotulo: MOTIVOS_SAIDA[k] ?? k, valor: v })).sort((a, b) => b.valor - a.valor)} />
            ) : <p className="text-xs text-texto-2">Menos de 3 respostas no período.</p>}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-marinho">Notas por dimensão (1–5)</h3>
            {d.pesquisa.suficiente && d.pesquisa.notas ? (
              <GraficoBarrasH maximo={5} casas={1} dados={Object.entries(DIMENSOES).map(([k, r]) => ({ rotulo: r, valor: Number(d.pesquisa.notas![k]) })).sort((a, b) => a.valor - b.valor)} />
            ) : <p className="text-xs text-texto-2">Menos de 3 respostas no período.</p>}
          </div>
        </div>
      </Pagina>

      <Pagina titulo="Contratação — recrutamento e seleção" n={4}>
        <div className="grid grid-cols-4 gap-3">
          <Kpi rotulo="Vagas fechadas no mês" valor={num(m.rs.fechadasNoPeriodo, 0)} />
          <Kpi rotulo="Dentro do SLA (12m)" valor={pct(d.rs.dentroSla, 0)} s={avaliar(d.rs.dentroSla, m.metas.sla, "maior")} />
          <Kpi rotulo="Aceite de proposta (12m)" valor={pct(d.rs.taxaAceite, 0)} detalhe={`${d.rs.propostasAceitas} de ${d.rs.propostasFeitas}`} />
          <Kpi rotulo="Custo por contratação (12m)" valor={reais(d.rs.custoPorContratacao)} />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-6">
          <div>
            <h3 className="mb-2 text-sm font-semibold text-marinho">Conversão por etapa do funil (12 meses)</h3>
            {d.rs.conversao.some((x) => x.entraram) ? (
              <GraficoBarrasH maximo={100} sufixo="%" dados={d.rs.conversao.map((x) => ({ rotulo: x.etapa, valor: Math.round(x.taxa ?? 0) }))} />
            ) : <p className="text-xs text-texto-2">Sem candidatos no período.</p>}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-marinho">Contratações por origem (12 meses)</h3>
            {Object.keys(d.rs.contratadosPorOrigem).length ? (
              <GraficoBarrasH dados={Object.entries(d.rs.contratadosPorOrigem).map(([k, v]) => ({ rotulo: ORIGENS[k] ?? k, valor: v })).sort((a, b) => b.valor - a.valor)} />
            ) : <p className="text-xs text-texto-2">Nenhuma contratação no período.</p>}
          </div>
        </div>
      </Pagina>

      <Pagina titulo="Integração e engajamento" n={5}>
        <div className="grid grid-cols-4 gap-3">
          <Kpi rotulo="Onboardings em andamento" valor={num(m.onboarding.emAndamento, 0)} />
          <Kpi rotulo="Tarefas no prazo (12m)" valor={pct(d.onboarding.noPrazo, 0)} s={avaliar(d.onboarding.noPrazo, m.metas.tarefas_no_prazo, "maior")} />
          <Kpi rotulo="Participação na integração (12m)" valor={pct(d.onboarding.participacaoIntegracao, 0)} />
          <Kpi rotulo="Tarefas atrasadas hoje" valor={num(m.onboarding.totalAtrasadas, 0)} />
          <Kpi rotulo="Adesão média às ações (mês)" valor={pct(m.endomarketing.adesaoMedia, 0)} />
          <Kpi rotulo="Satisfação com as ações (12m)" valor={num(d.endomarketing.satisfacaoMedia, 1)} s={avaliar(d.endomarketing.satisfacaoMedia, m.metas.satisfacao_acoes, "maior", 0.3)} />
          <Kpi rotulo="Orçamento do mês" valor={reais(m.endomarketing.realizado)} detalhe={`previsto ${reais(m.endomarketing.previsto)}`} />
          <Kpi rotulo="Custo por participante (mês)" valor={reais(m.endomarketing.custoPorParticipante)} />
        </div>
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-marinho">
            Experiência dos novos colaboradores {d.notasOb ? `— pesquisa de ${d.notasOb.marco} dias (12 meses)` : ""}
          </h3>
          {d.notasOb ? (
            <GraficoBarrasH maximo={5} casas={1} dados={Object.entries(DIMENSOES_ONBOARDING).map(([k, r]) => ({ rotulo: r, valor: Number(d.notasOb!.notas[k]) })).sort((a, b) => a.valor - b.valor)} />
          ) : <p className="text-xs text-texto-2">Menos de 3 respostas por marco no período.</p>}
        </div>
        {m.agenda.length > 0 && (
          <>
            <h3 className="mt-5 mb-2 text-sm font-semibold text-marinho">Próximos 30 dias (a partir de hoje)</h3>
            <ul className="columns-2 gap-6 text-xs">
              {m.agenda.slice(0, 20).map((it, i) => <li key={i} className="mb-1 break-inside-avoid"><b>{dataBR(it.data).slice(0, 5)}</b> · {it.titulo}</li>)}
            </ul>
          </>
        )}
      </Pagina>
    </div>
  );
}
