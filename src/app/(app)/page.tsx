import type { Metadata } from "next";
import Link from "next/link";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, CartaoKpi, Aviso, SeloStatus, type Status } from "@/components/ui";
import { calcularTurnover, listaMeses } from "@/lib/indicadores/turnover";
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

function mesHoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function mesesAntes(aaaamm: string, n: number) {
  const [a, m] = aaaamm.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function PainelPage({ searchParams }: PageProps<"/">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;
  const valido = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);
  const ate = valido(sp.ate) ? (sp.ate as string) : mesHoje();
  let de = valido(sp.de) ? (sp.de as string) : mesesAntes(ate, 11);
  if (de > ate) de = mesesAntes(ate, 11);
  // Gestor vê só a própria área
  const area = ctx.areaGestor ?? (typeof sp.area === "string" && sp.area ? sp.area : null);

  const meses = listaMeses(`${de}-01`, `${ate}-01`);
  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: colabs }, { data: desls }, { data: hcs }, { data: areas }, { data: pesq }, convRes] = await Promise.all([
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
  ]);

  const hoje = new Date().toISOString().slice(0, 10);
  const r = calcularTurnover(colabs ?? [], desls ?? [], hcs ?? [], meses, area, hoje);
  const pesquisa = (pesq ?? { respostas: 0, suficiente: false }) as Pesquisa;
  const meta = ctx.empresa.meta_turnover !== null ? Number(ctx.empresa.meta_turnover) : null;

  const atual = r.meses[r.meses.length - 1];
  const anterior = r.meses[r.meses.length - 2];
  const variacao = (a?: number | null, b?: number | null) => (a != null && b != null ? a - b : null);

  // Taxa de resposta e pesquisas pendentes (só RH)
  type Conv = { desligamento_id: string; expira_em: string; respondido_em: string | null; enviado_em: string; lembrete_enviado_em: string | null; desligamentos: { data_desligamento: string; colaboradores: { nome: string; area_id: string | null } } };
  const convs = ((convRes.data ?? []) as unknown as Conv[]).filter((c) => {
    const d = c.desligamentos?.data_desligamento;
    return d && d >= meses[0] && d <= `${ate}-31` && (!area || c.desligamentos.colaboradores?.area_id === area);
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
      {(areasAcima.length > 0 || paraLembrar.length > 0) && (
        <div className="mb-6 space-y-2">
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

      {/* KPIs */}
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
