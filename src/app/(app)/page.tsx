import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, Sheet, CalendarDays, Sprout, Briefcase, PartyPopper } from "lucide-react";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, CartaoKpi, Aviso, SeloStatus } from "@/components/ui";
import { lerPeriodo } from "@/lib/periodo";
import { carregarConsolidado } from "@/lib/indicadores/consolidado";
import { avaliar } from "@/lib/metas";
import {
  pct, num, reais, mesCurto, dataBR, MOTIVOS_SAIDA, DIMENSOES, DIMENSOES_ONBOARDING, TIPOS_DESLIGAMENTO, RESPONSAVEIS, ORIGENS,
} from "@/lib/formato";
import { GraficoTurnover, GraficoBarrasH } from "./graficos";

export const metadata: Metadata = { title: "Painel" };

const ICONE_AGENDA = { acao: PartyPopper, onboarding: Sprout, vaga: Briefcase } as const;
const ROTULO_AGENDA = { acao: "Endomarketing", onboarding: "Onboarding", vaga: "R&S" } as const;

export default async function PainelPage({ searchParams }: PageProps<"/">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const { de, ate, meses, inicio, fim } = lerPeriodo(sp);
  // Gestor vê só a própria área
  const area = ctx.areaGestor ?? (typeof sp.area === "string" && sp.area ? sp.area : null);

  const supabase = await createClient();
  const c = await carregarConsolidado(supabase, {
    empresaId: ctx.empresa.id,
    metaTurnover: ctx.empresa.meta_turnover !== null ? Number(ctx.empresa.meta_turnover) : null,
    podeEditar: ctx.podeEditar,
    meses,
    inicio,
    fim,
    area,
  });
  const { metas, turnover: r, rs, onboarding: ob, endomarketing: em, pesquisa } = c;

  const atual = r.meses[r.meses.length - 1];
  const anterior = r.meses[r.meses.length - 2];
  const variacao = (a?: number | null, b?: number | null) => (a != null && b != null ? a - b : null);
  const nomeArea = area ? c.areas.find((a) => a.id === area)?.nome : null;
  const qsFiltro = new URLSearchParams({ de, ate, ...(area ? { area } : {}) }).toString();

  const sTurnover = avaliar(atual.turnover, metas.turnover, "menor");
  const sFechamento = avaliar(rs.tempoMedioFechamento, metas.tempo_fechamento, "menor");
  const sRetencao = avaliar(rs.retencao90, metas.retencao90, "maior");
  const sSatOb = avaliar(c.satisfacaoOb, metas.satisfacao_onboarding, "maior", 0.3);
  const sExecucao = avaliar(em.execucao, metas.execucao_endomarketing, "maior");

  const dadosGrafico = r.meses.map((m) => ({
    mes: mesCurto(m.mes),
    turnover: m.turnover === null ? null : Number(m.turnover.toFixed(2)),
    admissoes: m.admissoes,
    desligamentos: m.desligamentos,
    headcount: m.headcount,
  }));

  const temAlertas = c.vagasForaSla.length || ob.totalAtrasadas || c.areasAcima.length || c.paraLembrar;

  return (
    <>
      <Cabecalho
        titulo="Painel executivo"
        descricao={`${ctx.empresa.nome}${nomeArea ? ` · ${nomeArea}` : ""} · ${mesCurto(meses[0])} a ${mesCurto(atual.mes)} — estamos contratando bem, integrando bem e retendo?`}
        acoes={
          <>
            <Link href={`/relatorio?mes=${ate}${area ? `&area=${area}` : ""}`} className="btn-secundario" target="_blank">
              <FileDown className="size-4" aria-hidden />Relatório PDF
            </Link>
            {ctx.podeEditar && (
              <a href={`/exportar?${qsFiltro}`} className="btn-secundario">
                <Sheet className="size-4" aria-hidden />Exportar Excel
              </a>
            )}
          </>
        }
      />

      {/* Filtros em uma linha acima de tudo (RF-DB01) */}
      <form className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="rotulo" htmlFor="de">De</label>
          <input id="de" name="de" type="month" defaultValue={de} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="ate">Até</label>
          <input id="ate" name="ate" type="month" defaultValue={ate} className="campo" />
        </div>
        {!ctx.areaGestor && (
          <div>
            <label className="rotulo" htmlFor="area">Área</label>
            <select id="area" name="area" defaultValue={area ?? ""} className="campo">
              <option value="">Todas</option>
              {c.areas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
        )}
        <button className="btn-secundario">Aplicar</button>
      </form>

      {/* Alertas */}
      {temAlertas ? (
        <div className="mb-6 space-y-2">
          {c.vagasForaSla.length > 0 && (
            <Aviso tipo="erro">
              {c.vagasForaSla.length} vaga(s) fora do prazo:{" "}
              {c.vagasForaSla.slice(0, 3).map((v, i) => (
                <span key={v.id}>{i > 0 && ", "}<Link href={`/vagas/${v.id}`} className="font-medium underline">{v.titulo}</Link></span>
              ))}
              {c.vagasForaSla.length > 3 && "…"}
            </Aviso>
          )}
          {ob.totalAtrasadas > 0 && (
            <Aviso tipo="erro">
              {ob.totalAtrasadas} tarefa(s) de onboarding atrasada(s) ({Object.entries(ob.atrasadasPorResponsavel).map(([k, v]) => `${RESPONSAVEIS[k]} ${v}`).join(" · ")}).{" "}
              <Link href="/onboarding/pendencias" className="font-medium underline">Ver pendências</Link>
            </Aviso>
          )}
          {c.areasAcima.map((a) => (
            <Aviso key={a.id} tipo="erro">
              <b>{a.nome}</b>: turnover de {pct(a.to)} em {mesCurto(atual.mes)}, acima da meta de {pct(metas.turnover)}.
            </Aviso>
          ))}
          {c.paraLembrar > 0 && (
            <Aviso>
              {c.paraLembrar} pesquisa(s) de desligamento sem resposta há mais de 3 dias.{" "}
              <Link href="/desligamentos" className="font-medium underline">Enviar lembrete</Link>
            </Aviso>
          )}
        </div>
      ) : null}

      {/* Linha principal de KPIs (PRD — conteúdo da tela) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoKpi
          rotulo="Vagas abertas"
          valor={num(rs.vagasAbertas, 0)}
          detalhe={`${rs.fechadasNoPeriodo} fechada(s) no período`}
          status={rs.vagasAbertas ? (c.vagasForaSla.length ? "critico" : "ok") : undefined}
          statusTexto={rs.vagasAbertas ? (c.vagasForaSla.length ? `${c.vagasForaSla.length} fora do prazo` : "Todas no prazo") : undefined}
          href="/vagas"
        />
        <CartaoKpi
          rotulo="Tempo médio de fechamento"
          valor={rs.tempoMedioFechamento === null ? "—" : `${num(rs.tempoMedioFechamento, 0)} dias`}
          detalhe={`Dentro do SLA: ${pct(rs.dentroSla, 0)}`}
          status={sFechamento?.status}
          statusTexto={sFechamento?.texto}
          href="/vagas?status=fechada"
        />
        <CartaoKpi
          rotulo={`Turnover — ${mesCurto(atual.mes)}`}
          valor={pct(atual.turnover)}
          variacao={variacao(atual.turnover, anterior?.turnover)}
          menorMelhor
          detalhe={`média do período ${pct(r.turnoverMedio)}`}
          status={sTurnover?.status ?? "neutro"}
          statusTexto={sTurnover?.texto ?? "Defina a meta em Empresas"}
          href={ctx.podeEditar ? "/desligamentos" : undefined}
        />
        <CartaoKpi
          rotulo="Retenção 90 dias"
          valor={pct(rs.retencao90, 0)}
          detalhe={rs.contratadosAvaliaveis90 ? `${rs.contratadosAvaliaveis90} contratado(s) com 90+ dias` : "Sem contratados com 90+ dias no período"}
          status={sRetencao?.status}
          statusTexto={sRetencao?.texto}
          href="/vagas"
        />
        <CartaoKpi
          rotulo="Satisfação do onboarding (1–5)"
          valor={c.satisfacaoOb === null ? "—" : num(c.satisfacaoOb, 1)}
          detalhe={c.satisfacaoOb === null ? `${c.respostasOb} resposta(s) — mínimo 3 por marco` : `pesquisas 30/60/90 · ${c.respostasOb} respostas`}
          status={sSatOb?.status}
          statusTexto={sSatOb?.texto}
          href="/onboarding"
        />
        <CartaoKpi
          rotulo="Ações de endomarketing realizadas"
          valor={pct(em.execucao, 0)}
          detalhe={`${em.realizadas} de ${em.planejadas} previstas até hoje`}
          status={sExecucao?.status}
          statusTexto={sExecucao?.texto}
          href="/endomarketing"
        />
      </div>

      {/* Turnover 12 meses */}
      <section className="cartao mt-6 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-marinho">Turnover mensal</h2>
          {metas.turnover !== null && <span className="text-xs text-texto-2">Linha tracejada = meta de {pct(metas.turnover)}</span>}
        </div>
        <GraficoTurnover dados={dadosGrafico} meta={metas.turnover} />
        {r.meses.some((m) => !m.headcountInformado) && (
          <p className="mt-2 text-xs text-texto-2">
            Meses sem headcount informado usam a média de ativos do cadastro.{" "}
            {ctx.podeEditar && <Link href="/headcount" className="underline">Informar headcount</Link>}
          </p>
        )}
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-ardosia">Ver tabela</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Mês</th><th>Headcount</th><th>Admissões</th><th>Desligamentos</th><th>Voluntários</th><th>Turnover</th><th>Voluntário</th><th>Meta</th></tr></thead>
              <tbody>
                {r.meses.map((m) => {
                  const s = avaliar(m.turnover, metas.turnover, "menor");
                  return (
                    <tr key={m.mes}>
                      <td>{mesCurto(m.mes)}</td>
                      <td>{num(m.headcount)}{!m.headcountInformado && <span className="text-texto-2"> (cadastro)</span>}</td>
                      <td>{m.admissoes}</td>
                      <td>{m.desligamentos}</td>
                      <td>{m.voluntarios}</td>
                      <td>{pct(m.turnover)}</td>
                      <td>{pct(m.turnoverVoluntario)}</td>
                      <td>{s ? <SeloStatus status={s.status} texto={s.status === "ok" ? "OK" : s.status === "atencao" ? "Perto" : "Acima"} /> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Funil de R&S</h2>
          <p className="mb-4 text-xs text-texto-2">% dos candidatos que avançam em cada etapa</p>
          {rs.conversao.some((x) => x.entraram) ? (
            <GraficoBarrasH maximo={100} sufixo="%" dados={rs.conversao.map((x) => ({ rotulo: x.etapa, valor: Math.round(x.taxa ?? 0) }))} />
          ) : (
            <p className="text-sm text-texto-2">Ainda não há candidatos no período.</p>
          )}
        </section>

        {/* Próximos 30 dias */}
        <section className="cartao p-5">
          <h2 className="mb-3 flex items-center gap-1.5 font-semibold text-marinho"><CalendarDays className="size-4" aria-hidden />Próximos 30 dias</h2>
          {c.agenda.length ? (
            <ul className="max-h-80 space-y-2.5 overflow-y-auto text-sm">
              {c.agenda.slice(0, 30).map((it, i) => {
                const Icone = ICONE_AGENDA[it.tipo];
                return (
                  <li key={i} className="flex gap-2">
                    <span className="w-11 shrink-0 text-xs font-semibold text-texto-2">{dataBR(it.data).slice(0, 5)}</span>
                    <Icone aria-hidden className="mt-0.5 size-3.5 shrink-0 text-aco" />
                    <span className="min-w-0">
                      <Link href={it.href} className="hover:underline">{it.titulo}</Link>
                      <span className="block text-xs text-texto-2">{ROTULO_AGENDA[it.tipo]}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-texto-2">Nada agendado.</p>
          )}
        </section>
      </div>

      {/* Blocos por módulo */}
      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-texto-2 uppercase">Contratação</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CartaoKpi rotulo="Taxa de aceite de proposta" valor={pct(rs.taxaAceite, 0)} detalhe={`${rs.propostasAceitas} de ${rs.propostasFeitas}`} />
        <CartaoKpi rotulo="Candidatos por vaga" valor={num(rs.candidatosPorVaga, 1)} />
        <CartaoKpi
          rotulo="Fonte que mais contrata"
          valor={rs.fonteQueMaisContrata ? ORIGENS[rs.fonteQueMaisContrata] : "—"}
          detalhe={rs.fonteQueMaisContrata ? `${rs.contratadosPorOrigem[rs.fonteQueMaisContrata]} contratação(ões)` : undefined}
        />
        <CartaoKpi rotulo="Custo por contratação" valor={reais(rs.custoPorContratacao)} />
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-texto-2 uppercase">Retenção</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CartaoKpi
          rotulo={`Turnover voluntário — ${mesCurto(atual.mes)}`}
          valor={pct(atual.turnoverVoluntario)}
          variacao={variacao(atual.turnoverVoluntario, anterior?.turnoverVoluntario)}
          menorMelhor
        />
        <CartaoKpi rotulo="Turnover precoce (< 90 dias)" valor={pct(r.turnoverPrecoce)} detalhe={`${r.saidasPrecoces} de ${r.admissoes} admissões`} />
        <CartaoKpi
          rotulo="eNPS de saída"
          valor={pesquisa.suficiente ? num(pesquisa.enps, 0) : "—"}
          detalhe={pesquisa.suficiente ? `${pesquisa.respostas} respostas` : `${pesquisa.respostas} resposta(s) — mínimo 3`}
          status={pesquisa.suficiente ? avaliar(pesquisa.enps, metas.enps, "maior", 20)?.status : undefined}
          statusTexto={pesquisa.suficiente ? avaliar(pesquisa.enps, metas.enps, "maior", 20)?.texto : undefined}
        />
        <CartaoKpi
          rotulo="Taxa de resposta (desligamento)"
          valor={pct(c.taxaResposta, 0)}
          detalhe={`Tempo médio de casa na saída: ${r.tempoMedioCasaMeses === null ? "—" : `${num(r.tempoMedioCasaMeses, 1)} meses`}`}
          status={avaliar(c.taxaResposta, metas.taxa_resposta, "maior")?.status}
          statusTexto={avaliar(c.taxaResposta, metas.taxa_resposta, "maior")?.texto}
        />
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-texto-2 uppercase">Integração e engajamento</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <CartaoKpi
          rotulo="Tarefas de onboarding no prazo"
          valor={pct(ob.noPrazo, 0)}
          detalhe={`${ob.emAndamento} onboarding(s) em andamento`}
          status={avaliar(ob.noPrazo, metas.tarefas_no_prazo, "maior")?.status}
          statusTexto={avaliar(ob.noPrazo, metas.tarefas_no_prazo, "maior")?.texto}
          href="/onboarding/pendencias"
        />
        <CartaoKpi rotulo="Participação na integração" valor={pct(ob.participacaoIntegracao, 0)} detalhe={`${ob.admitidosComIntegracao} admitido(s) com encontro previsto`} />
        <CartaoKpi rotulo="Adesão média às ações" valor={pct(em.adesaoMedia, 0)} detalhe={`Custo por participante: ${reais(em.custoPorParticipante)}`} />
        <CartaoKpi
          rotulo="Satisfação com as ações (1–5)"
          valor={num(em.satisfacaoMedia, 1)}
          detalhe={`Orçamento: ${reais(em.realizado)} de ${reais(em.previsto)}`}
          status={avaliar(em.satisfacaoMedia, metas.satisfacao_acoes, "maior", 0.3)?.status}
          statusTexto={avaliar(em.satisfacaoMedia, metas.satisfacao_acoes, "maior", 0.3)?.texto}
        />
      </div>

      {/* Gráficos de pesquisa */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Motivos de saída</h2>
          <p className="mb-4 text-xs text-texto-2">Motivo principal declarado na pesquisa de desligamento</p>
          {pesquisa.suficiente && pesquisa.motivos ? (
            <GraficoBarrasH dados={Object.entries(pesquisa.motivos).map(([k, v]) => ({ rotulo: MOTIVOS_SAIDA[k] ?? k, valor: v })).sort((a, b) => b.valor - a.valor)} />
          ) : <MinimoRespostas n={pesquisa.respostas} />}
        </section>
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Notas por dimensão — desligamento</h2>
          <p className="mb-4 text-xs text-texto-2">Escala de 1 a 5 — onde a experiência falha</p>
          {pesquisa.suficiente && pesquisa.notas ? (
            <GraficoBarrasH maximo={5} casas={1} dados={Object.entries(DIMENSOES).map(([k, rot]) => ({ rotulo: rot, valor: Number(pesquisa.notas![k]) })).sort((a, b) => a.valor - b.valor)} />
          ) : <MinimoRespostas n={pesquisa.respostas} />}
        </section>
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Notas por dimensão — onboarding</h2>
          <p className="mb-4 text-xs text-texto-2">{c.notasOb ? `Pesquisa de ${c.notasOb.marco} dias · escala de 1 a 5` : "Escala de 1 a 5"}</p>
          {c.notasOb ? (
            <GraficoBarrasH maximo={5} casas={1} dados={Object.entries(DIMENSOES_ONBOARDING).map(([k, rot]) => ({ rotulo: rot, valor: Number(c.notasOb!.notas[k]) })).sort((a, b) => a.valor - b.valor)} />
          ) : <MinimoRespostas n={c.respostasOb} />}
        </section>
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Desligamentos por tipo</h2>
          <p className="mb-4 text-xs text-texto-2">Informado pelo RH no registro</p>
          {r.desligamentos ? (
            <GraficoBarrasH dados={Object.entries(r.porTipo).map(([k, v]) => ({ rotulo: TIPOS_DESLIGAMENTO[k] ?? k, valor: v })).sort((a, b) => b.valor - a.valor)} />
          ) : <p className="text-sm text-texto-2">Nenhum desligamento no período.</p>}
        </section>
      </div>
    </>
  );
}

function MinimoRespostas({ n }: { n: number }) {
  return (
    <p className="text-sm text-texto-2">
      {n} resposta(s) no recorte. Para proteger a identidade de quem respondeu, os resultados aparecem a partir de 3 respostas.
    </p>
  );
}
