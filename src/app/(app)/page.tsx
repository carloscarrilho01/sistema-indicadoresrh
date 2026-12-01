import type { Metadata } from "next";
import Link from "next/link";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, CartaoKpi, Aviso, SeloStatus, type Status } from "@/components/ui";
import { calcularTurnover } from "@/lib/indicadores/turnover";
import { calcularRS } from "@/lib/indicadores/rs";
import { lerPeriodo } from "@/lib/periodo";
import { calcularOnboarding, type PesquisaOB } from "@/lib/indicadores/onboarding";
import { RESPONSAVEIS } from "@/lib/formato";
import { pct, num, mesCurto, MOTIVOS_SAIDA, DIMENSOES, TIPOS_DESLIGAMENTO } from "@/lib/formato";
import { situacaoPesquisa } from "./desligamentos/selo-pesquisa";
import { GraficoTurnover, GraficoBarrasH } from "./graficos";

export const metadata: Metadata = { title: "Painel" };

type Pesquisa = {
  respostas: number;
  suficiente: boolean;
  enps?: number;
  notas?: Record<string, number>;
  motivos?: Record<string, number>;
  voltaria?: { sim: number; talvez: number; nao: number };
};

function statusMeta(valor: number | null, meta: number | null): Status {
  if (valor === null || meta === null) return "neutro";
  if (valor <= meta) return "ok";
  if (valor <= meta * 1.25) return "atencao";
  return "critico";
}

export default async function PainelPage({ searchParams }: PageProps<"/">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const { de, ate, meses, inicio, fim } = lerPeriodo(sp);
  // Gestor vê só a própria área
  const area = ctx.areaGestor ?? (typeof sp.area === "string" && sp.area ? sp.area : null);

  const supabase = await createClient();
  const eid = ctx.empresa.id;

  let qVagas = supabase.from("vagas").select("id, titulo, status, data_abertura, prazo, data_fechamento, custo, area_id").eq("empresa_id", eid);
  if (area) qVagas = qVagas.eq("area_id", area);

  const [
    { data: colabs }, { data: desls }, { data: hcs }, { data: areas }, { data: pesq }, convRes,
    { data: vagas }, { data: cands }, { data: etapas }, { data: obs }, { data: obTarefas }, { data: pesqOb },
  ] = await Promise.all([
    supabase.from("colaboradores").select("id, area_id, data_admissao, data_desligamento").eq("empresa_id", eid).limit(5000),
    supabase.from("desligamentos").select("colaborador_id, tipo, data_desligamento").eq("empresa_id", eid).limit(5000),
    supabase.from("headcount_mensal").select("area_id, mes, quantidade").eq("empresa_id", eid).gte("mes", meses[0]),
    supabase.from("areas").select("id, nome").eq("empresa_id", eid).order("nome"),
    supabase.rpc("indicadores_pesquisa_desligamento", {
      p_empresa: eid,
      p_inicio: meses[0],
      p_fim: `${ate}-28`,
      p_area: area,
    }),
    ctx.podeEditar
      ? supabase
          .from("convites_desligamento")
          .select("desligamento_id, expira_em, respondido_em, enviado_em, lembrete_enviado_em, desligamentos(data_desligamento, colaboradores(nome, area_id))")
          .eq("empresa_id", eid)
      : Promise.resolve({ data: null }),
    qVagas.limit(2000),
    supabase
      .from("candidatos")
      .select("vaga_id, origem, ordem_max, situacao, data_contratacao, colaborador_id, colaboradores(id, data_admissao, data_desligamento)")
      .eq("empresa_id", eid)
      .limit(10000),
    supabase.from("etapas_funil").select("id, nome, ordem, tipo").eq("empresa_id", eid),
    supabase.from("onboardings").select("id, status, data_admissao, colaboradores(area_id)").eq("empresa_id", eid).limit(2000),
    supabase.from("onboarding_tarefas").select("onboarding_id, responsavel, tipo, prazo, status, concluida_em").eq("empresa_id", eid).limit(20000),
    supabase.rpc("indicadores_pesquisa_onboarding", { p_empresa: eid, p_inicio: inicio, p_fim: fim, p_area: area }),
  ]);

  const hoje = new Date().toISOString().slice(0, 10);
  const r = calcularTurnover(colabs ?? [], desls ?? [], hcs ?? [], meses, area, hoje);
  const vagaIds = new Set((vagas ?? []).map((v) => v.id));
  const candsArea = (cands ?? []).filter((c) => vagaIds.has(c.vaga_id));
  const rs = calcularRS(
    (vagas ?? []).map((v) => ({ ...v, custo: v.custo === null ? null : Number(v.custo) })),
    candsArea,
    etapas ?? [],
    candsArea.flatMap((c) => {
      const col = c.colaboradores as unknown as { id: string; data_admissao: string; data_desligamento: string | null } | null;
      return col ? [col] : [];
    }),
    inicio,
    fim,
    new Date().toISOString().slice(0, 10),
  );
  const vagasForaSla = (vagas ?? []).filter(
    (v) => (v.status === "aberta" || v.status === "em_andamento") && v.prazo && v.prazo < new Date().toISOString().slice(0, 10),
  );
  const pesquisa = (pesq ?? { respostas: 0, suficiente: false }) as Pesquisa;

  // Onboarding
  const obsArea = ((obs ?? []) as unknown as { id: string; status: string; data_admissao: string; colaboradores: { area_id: string | null } | null }[])
    .filter((o) => !area || o.colaboradores?.area_id === area);
  const ob = calcularOnboarding(obsArea, obTarefas ?? [], inicio, fim, new Date().toISOString().slice(0, 10));
  const pOb = (pesqOb ?? {}) as Partial<PesquisaOB>;
  const marcosOk = (["30", "60", "90"] as const).map((m) => pOb[m]).filter((x) => x?.suficiente);
  const satisfacaoOb = marcosOk.length
    ? marcosOk.reduce((s, x) => s + x!.media! * x!.respostas, 0) / marcosOk.reduce((s, x) => s + x!.respostas, 0)
    : null;
  const respostasOb = (["30", "60", "90"] as const).reduce((s, m) => s + (pOb[m]?.respostas ?? 0), 0);
  const meta = ctx.empresa.meta_turnover !== null ? Number(ctx.empresa.meta_turnover) : null;

  const atual = r.meses[r.meses.length - 1];
  const anterior = r.meses[r.meses.length - 2];
  const variacao = (a?: number | null, b?: number | null) => (a != null && b != null ? a - b : null);

  // Taxa de resposta e pesquisas pendentes (só RH)
  type Conv = { desligamento_id: string; expira_em: string; respondido_em: string | null; enviado_em: string; lembrete_enviado_em: string | null; desligamentos: { data_desligamento: string; colaboradores: { nome: string; area_id: string | null } } };
  const convs = ((convRes.data ?? []) as unknown as Conv[]).filter((c) => {
    const d = c.desligamentos?.data_desligamento;
    return d && d >= inicio && d <= fim && (!area || c.desligamentos.colaboradores?.area_id === area);
  });
  const taxaResposta = convs.length ? (convs.filter((c) => c.respondido_em).length / convs.length) * 100 : null;
  const paraLembrar = convs.filter((c) => situacaoPesquisa(c) === "lembrar");

  // Alerta: áreas acima da meta no último mês
  const areasAcima =
    meta !== null && !area
      ? (areas ?? [])
          .map((a) => ({ nome: a.nome, to: calcularTurnover(colabs ?? [], desls ?? [], hcs ?? [], [atual.mes], a.id, hoje).meses[0].turnover }))
          .filter((a) => a.to !== null && a.to > meta)
      : [];

  const dadosGrafico = r.meses.map((m) => ({
    mes: mesCurto(m.mes),
    turnover: m.turnover === null ? null : Number(m.turnover.toFixed(2)),
    admissoes: m.admissoes,
    desligamentos: m.desligamentos,
    headcount: m.headcount,
  }));
  const semHeadcountInformado = r.meses.some((m) => !m.headcountInformado);

  const nomeArea = area ? areas?.find((a) => a.id === area)?.nome : null;

  return (
    <>
      <Cabecalho
        titulo="Painel de indicadores"
        descricao={`${ctx.empresa.nome}${nomeArea ? ` · ${nomeArea}` : ""} · ${mesCurto(meses[0])} a ${mesCurto(atual.mes)}`}
      />

      {/* Filtros em uma linha acima de tudo */}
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
              {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
        )}
        <button className="btn-secundario">Aplicar</button>
      </form>

      {/* Alertas */}
      {(areasAcima.length > 0 || paraLembrar.length > 0 || vagasForaSla.length > 0 || ob.totalAtrasadas > 0) && (
        <div className="mb-6 space-y-2">
          {ob.totalAtrasadas > 0 && (
            <Aviso tipo="erro">
              {ob.totalAtrasadas} tarefa(s) de onboarding atrasada(s) (
              {Object.entries(ob.atrasadasPorResponsavel).map(([k, v]) => `${RESPONSAVEIS[k]} ${v}`).join(" · ")}).{" "}
              <Link href="/onboarding/pendencias" className="font-medium underline">Ver pendências</Link>
            </Aviso>
          )}
          {vagasForaSla.length > 0 && (
            <Aviso tipo="erro">
              {vagasForaSla.length} vaga(s) fora do prazo combinado:{" "}
              {vagasForaSla.slice(0, 3).map((v, i) => (
                <span key={v.id}>
                  {i > 0 && ", "}
                  <Link href={`/vagas/${v.id}`} className="font-medium underline">{v.titulo}</Link>
                </span>
              ))}
              {vagasForaSla.length > 3 && "…"}
            </Aviso>
          )}
          {areasAcima.map((a) => (
            <Aviso key={a.nome} tipo="erro">
              <b>{a.nome}</b>: turnover de {pct(a.to)} em {mesCurto(atual.mes)}, acima da meta de {pct(meta)}.
            </Aviso>
          ))}
          {paraLembrar.length > 0 && (
            <Aviso>
              {paraLembrar.length} pesquisa(s) de desligamento sem resposta há mais de 3 dias.{" "}
              <Link href="/desligamentos" className="font-medium underline">Ver e enviar lembrete</Link>
            </Aviso>
          )}
        </div>
      )}

      {/* KPIs — Recrutamento */}
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-texto-2 uppercase">Contratação</h2>
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoKpi
          rotulo="Vagas abertas"
          valor={num(rs.vagasAbertas, 0)}
          detalhe={`${rs.fechadasNoPeriodo} fechada(s) no período`}
          status={rs.vagasAbertas ? (vagasForaSla.length ? "critico" : "ok") : undefined}
          statusTexto={rs.vagasAbertas ? (vagasForaSla.length ? `${vagasForaSla.length} fora do prazo` : "Todas no prazo") : undefined}
          href="/vagas"
        />
        <CartaoKpi
          rotulo="Tempo médio de fechamento"
          valor={rs.tempoMedioFechamento === null ? "—" : `${num(rs.tempoMedioFechamento, 0)} dias`}
          detalhe={`Dentro do SLA: ${pct(rs.dentroSla, 0)}`}
          href="/vagas?status=fechada"
        />
        <CartaoKpi
          rotulo="Retenção 90 dias"
          valor={pct(rs.retencao90, 0)}
          detalhe={rs.contratadosAvaliaveis90 ? `${rs.contratadosAvaliaveis90} contratado(s) com 90+ dias` : "Sem contratados com 90+ dias no período"}
          status={rs.retencao90 === null ? undefined : rs.retencao90 >= 90 ? "ok" : rs.retencao90 >= 75 ? "atencao" : "critico"}
          statusTexto={rs.retencao90 === null ? undefined : rs.retencao90 >= 90 ? "Boa contratação" : rs.retencao90 >= 75 ? "Atenção" : "Crítico"}
        />
      </div>

      {/* KPIs — Integração */}
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-texto-2 uppercase">Integração</h2>
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoKpi
          rotulo="Satisfação do onboarding (1–5)"
          valor={satisfacaoOb === null ? "—" : num(satisfacaoOb, 1)}
          detalhe={satisfacaoOb === null ? `${respostasOb} resposta(s) — mínimo 3 por marco` : `média das pesquisas 30/60/90 · ${respostasOb} respostas`}
          status={satisfacaoOb === null ? undefined : satisfacaoOb >= 4 ? "ok" : satisfacaoOb >= 3 ? "atencao" : "critico"}
          statusTexto={satisfacaoOb === null ? undefined : satisfacaoOb >= 4 ? "Boa experiência" : satisfacaoOb >= 3 ? "Atenção" : "Crítico"}
          href="/onboarding"
        />
        <CartaoKpi
          rotulo="Tarefas de onboarding no prazo"
          valor={pct(ob.noPrazo, 0)}
          detalhe={`${ob.emAndamento} onboarding(s) em andamento`}
          status={ob.noPrazo === null ? undefined : ob.noPrazo >= 85 ? "ok" : ob.noPrazo >= 70 ? "atencao" : "critico"}
          statusTexto={ob.noPrazo === null ? undefined : ob.noPrazo >= 85 ? "Processo em dia" : ob.noPrazo >= 70 ? "Atenção" : "Processo travando"}
          href="/onboarding/pendencias"
        />
        <CartaoKpi
          rotulo="Participação na integração"
          valor={pct(ob.participacaoIntegracao, 0)}
          detalhe={ob.admitidosComIntegracao ? `${ob.admitidosComIntegracao} admitido(s) com encontro previsto` : "Nenhum encontro previsto no período"}
        />
      </div>

      {/* KPIs — Retenção */}
      <h2 className="mb-3 text-sm font-semibold tracking-wide text-texto-2 uppercase">Retenção</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <CartaoKpi
          rotulo={`Turnover — ${mesCurto(atual.mes)}`}
          valor={pct(atual.turnover)}
          variacao={variacao(atual.turnover, anterior?.turnover)}
          menorMelhor
          detalhe={`média do período ${pct(r.turnoverMedio)}`}
          status={statusMeta(atual.turnover, meta)}
          statusTexto={meta === null ? "Defina a meta em Empresas" : statusMeta(atual.turnover, meta) === "ok" ? `Dentro da meta (${pct(meta)})` : `Acima da meta (${pct(meta)})`}
          href={ctx.podeEditar ? "/desligamentos" : undefined}
        />
        <CartaoKpi
          rotulo={`Turnover voluntário — ${mesCurto(atual.mes)}`}
          valor={pct(atual.turnoverVoluntario)}
          variacao={variacao(atual.turnoverVoluntario, anterior?.turnoverVoluntario)}
          menorMelhor
          detalhe={`média ${pct(r.turnoverVoluntarioMedio)}`}
        />
        <CartaoKpi
          rotulo="Turnover precoce (< 90 dias)"
          valor={pct(r.turnoverPrecoce)}
          detalhe={`${r.saidasPrecoces} saída(s) precoces ÷ ${r.admissoes} admissões no período`}
        />
        <CartaoKpi
          rotulo="Headcount atual"
          valor={num(r.headcountAtual, 0)}
          detalhe={`${r.admissoes} admissões · ${r.desligamentos} desligamentos no período`}
          href="/colaboradores"
        />
        <CartaoKpi
          rotulo="eNPS de saída"
          valor={pesquisa.suficiente ? num(pesquisa.enps, 0) : "—"}
          detalhe={pesquisa.suficiente ? `${pesquisa.respostas} respostas · escala −100 a +100` : `${pesquisa.respostas} resposta(s) — mínimo 3 para exibir`}
          status={pesquisa.suficiente ? (pesquisa.enps! >= 0 ? "ok" : pesquisa.enps! >= -30 ? "atencao" : "critico") : undefined}
          statusTexto={pesquisa.suficiente ? (pesquisa.enps! >= 0 ? "Positivo" : pesquisa.enps! >= -30 ? "Atenção" : "Crítico") : undefined}
        />
        <CartaoKpi
          rotulo="Tempo médio de casa na saída"
          valor={r.tempoMedioCasaMeses === null ? "—" : `${num(r.tempoMedioCasaMeses, 1)} meses`}
          detalhe={taxaResposta !== null ? `Taxa de resposta da pesquisa: ${pct(taxaResposta, 0)}` : undefined}
          status={taxaResposta !== null ? (taxaResposta >= 60 ? "ok" : taxaResposta >= 40 ? "atencao" : "critico") : undefined}
          statusTexto={taxaResposta !== null ? (taxaResposta >= 60 ? "Resposta acima de 60%" : "Resposta abaixo da meta de 60%") : undefined}
        />
      </div>

      {/* Turnover 12 meses */}
      <section className="cartao mt-6 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-marinho">Turnover mensal</h2>
          {meta !== null && <span className="text-xs text-texto-2">Linha tracejada = meta de {pct(meta)}</span>}
        </div>
        <GraficoTurnover dados={dadosGrafico} meta={meta} />
        {semHeadcountInformado && (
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
                {r.meses.map((m) => (
                  <tr key={m.mes}>
                    <td>{mesCurto(m.mes)}</td>
                    <td>{num(m.headcount)}{!m.headcountInformado && <span className="text-texto-2"> (cadastro)</span>}</td>
                    <td>{m.admissoes}</td>
                    <td>{m.desligamentos}</td>
                    <td>{m.voluntarios}</td>
                    <td>{pct(m.turnover)}</td>
                    <td>{pct(m.turnoverVoluntario)}</td>
                    <td><SeloStatus status={statusMeta(m.turnover, meta)} texto={meta === null ? "—" : statusMeta(m.turnover, meta) === "ok" ? "OK" : "Acima"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Motivos de saída</h2>
          <p className="mb-4 text-xs text-texto-2">Motivo principal declarado na pesquisa</p>
          {pesquisa.suficiente && pesquisa.motivos ? (
            <GraficoBarrasH
              dados={Object.entries(pesquisa.motivos)
                .map(([k, v]) => ({ rotulo: MOTIVOS_SAIDA[k] ?? k, valor: v }))
                .sort((a, b) => b.valor - a.valor)}
            />
          ) : (
            <MinimoRespostas n={pesquisa.respostas} />
          )}
        </section>

        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Nota média por dimensão</h2>
          <p className="mb-4 text-xs text-texto-2">Escala de 1 a 5 — onde a experiência falha</p>
          {pesquisa.suficiente && pesquisa.notas ? (
            <GraficoBarrasH
              maximo={5}
              casas={1}
              dados={Object.entries(DIMENSOES)
                .map(([k, rot]) => ({ rotulo: rot, valor: Number(pesquisa.notas![k]) }))
                .sort((a, b) => a.valor - b.valor)}
            />
          ) : (
            <MinimoRespostas n={pesquisa.respostas} />
          )}
        </section>

        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Desligamentos por tipo</h2>
          <p className="mb-4 text-xs text-texto-2">Informado pelo RH no registro</p>
          {r.desligamentos ? (
            <GraficoBarrasH
              dados={Object.entries(r.porTipo)
                .map(([k, v]) => ({ rotulo: TIPOS_DESLIGAMENTO[k] ?? k, valor: v }))
                .sort((a, b) => b.valor - a.valor)}
            />
          ) : (
            <p className="text-sm text-texto-2">Nenhum desligamento no período.</p>
          )}
        </section>

        <section className="cartao p-5">
          <h2 className="mb-1 font-semibold text-marinho">Voltaria a trabalhar aqui?</h2>
          <p className="mb-4 text-xs text-texto-2">Respostas da pesquisa de desligamento</p>
          {pesquisa.suficiente && pesquisa.voltaria ? (
            <GraficoBarrasH
              dados={[
                { rotulo: "Sim", valor: pesquisa.voltaria.sim },
                { rotulo: "Talvez", valor: pesquisa.voltaria.talvez },
                { rotulo: "Não", valor: pesquisa.voltaria.nao },
              ]}
            />
          ) : (
            <MinimoRespostas n={pesquisa.respostas} />
          )}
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
