import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Aviso, SeloStatus } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { dataBR, reais, ORIGENS, STATUS_VAGA, MOTIVO_VAGA, TIPO_CONTRATO } from "@/lib/formato";
import { diasEntre } from "@/lib/indicadores/turnover";
import { Kanban, type Candidato } from "./kanban";
import { VagaForm } from "../vaga-form";
import { adicionarCandidato, mudarStatusVaga, excluirVaga } from "../actions";

export const metadata: Metadata = { title: "Vaga" };

const TRANSICOES: Record<string, string[]> = {
  aberta: ["pausada", "fechada", "cancelada"],
  em_andamento: ["pausada", "fechada", "cancelada"],
  pausada: ["em_andamento", "cancelada"],
  fechada: ["em_andamento"],
  cancelada: ["aberta"],
};
const ROTULO_ACAO: Record<string, string> = {
  aberta: "Reabrir",
  em_andamento: "Retomar",
  pausada: "Pausar",
  fechada: "Fechar vaga",
  cancelada: "Cancelar vaga",
};

export default async function VagaPage({ params }: PageProps<"/vagas/[id]">) {
  const { id } = await params;
  const ctx = await exigirEmpresa();
  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: v }, { data: etapas }, { data: cands }, { data: hist }, { data: areas }, { data: cargos }, { data: desls }] = await Promise.all([
    supabase
      .from("vagas")
      .select("*, areas(nome), cargos(nome), desligamentos(id, colaboradores(nome))")
      .eq("id", id)
      .eq("empresa_id", eid)
      .maybeSingle(),
    supabase.from("etapas_funil").select("id, nome, ordem, tipo").eq("empresa_id", eid).order("ordem"),
    supabase
      .from("candidatos")
      .select("id, nome, email, telefone, origem, etapa_id, situacao, motivo_saida, data_contratacao")
      .eq("vaga_id", id)
      .order("created_at"),
    supabase.from("vagas_historico").select("status, em").eq("vaga_id", id).order("em", { ascending: false }),
    ctx.podeEditar ? supabase.from("areas").select("id, nome").eq("empresa_id", eid).order("nome") : Promise.resolve({ data: [] }),
    ctx.podeEditar ? supabase.from("cargos").select("id, nome").eq("empresa_id", eid).order("nome") : Promise.resolve({ data: [] }),
    ctx.podeEditar
      ? supabase.from("desligamentos").select("id, data_desligamento, colaboradores(nome)").eq("empresa_id", eid).order("data_desligamento", { ascending: false }).limit(100)
      : Promise.resolve({ data: [] }),
  ]);
  if (!v) notFound();

  const hoje = new Date().toISOString().slice(0, 10);
  const aberta = v.status === "aberta" || v.status === "em_andamento";
  const foraPrazo = aberta && v.prazo && v.prazo < hoje;
  const substituido = (v.desligamentos as { id: string; colaboradores: { nome: string } } | null);
  const dias = diasEntre(v.data_abertura, v.data_fechamento ?? hoje);

  return (
    <>
      <Cabecalho
        titulo={v.titulo}
        descricao={`${v.areas?.nome ?? "Sem área"} · ${MOTIVO_VAGA[v.motivo]} · ${TIPO_CONTRATO[v.tipo_contrato]} · ${v.quantidade} posição(ões)`}
        acoes={
          <>
            {ctx.podeEditar &&
              TRANSICOES[v.status]?.map((s) => (
                <BotaoAcao
                  key={s}
                  action={mudarStatusVaga.bind(null, v.id, s)}
                  className="btn-secundario"
                  confirmar={s === "cancelada" ? "Cancelar esta vaga?" : undefined}
                >
                  {ROTULO_ACAO[s]}
                </BotaoAcao>
              ))}
            <Link href="/vagas" className="btn-secundario">Voltar</Link>
          </>
        }
      />

      {foraPrazo && (
        <div className="mb-4">
          <Aviso tipo="erro">Vaga fora do prazo combinado (SLA: {dataBR(v.prazo)}). Aberta há {dias} dias.</Aviso>
        </div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">Situação</p>
          <div className="mt-2">
            <SeloStatus
              status={v.status === "fechada" ? "ok" : foraPrazo ? "critico" : "neutro"}
              texto={STATUS_VAGA[v.status]}
            />
          </div>
        </div>
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">{v.data_fechamento ? "Tempo de fechamento" : "Aberta há"}</p>
          <p className="mt-1 text-xl font-semibold text-marinho">{dias} dias</p>
        </div>
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">Prazo (SLA)</p>
          <p className="mt-1 text-xl font-semibold text-marinho">{dataBR(v.prazo)}</p>
        </div>
        <div className="cartao p-4">
          <p className="text-xs text-texto-2 uppercase">Faixa salarial</p>
          <p className="mt-1 text-xl font-semibold text-marinho">
            {v.salario_min || v.salario_max ? `${reais(v.salario_min)} – ${reais(v.salario_max)}` : "—"}
          </p>
        </div>
      </div>

      {substituido && (
        <p className="mb-4 text-sm text-texto-2">
          Substituição de <b className="text-marinho">{substituido.colaboradores.nome}</b>
          {ctx.podeEditar && <> · <Link href={`/desligamentos/${substituido.id}`} className="underline">ver desligamento</Link></>}
        </p>
      )}

      <section className="mb-6">
        <h2 className="mb-3 font-semibold text-marinho">Candidatos</h2>
        <Kanban etapas={etapas ?? []} candidatos={(cands ?? []) as Candidato[]} podeEditar={ctx.podeEditar && v.status !== "cancelada"} />
      </section>

      {ctx.podeEditar && v.status !== "cancelada" && v.status !== "fechada" && (
        <section className="cartao mb-6 p-5">
          <h2 className="mb-4 font-semibold text-marinho">Adicionar candidato</h2>
          <FormAcao action={adicionarCandidato.bind(null, v.id)} botao="Adicionar">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="rotulo" htmlFor="c-nome">Nome</label>
                <input id="c-nome" name="nome" required className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="c-email">E-mail</label>
                <input id="c-email" name="email" type="email" className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="c-tel">Telefone</label>
                <input id="c-tel" name="telefone" inputMode="tel" className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="c-origem">Origem</label>
                <select id="c-origem" name="origem" required defaultValue="" className="campo">
                  <option value="" disabled>Selecione…</option>
                  {Object.entries(ORIGENS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
                </select>
              </div>
            </div>
          </FormAcao>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {ctx.podeEditar && (
          <details className="cartao p-5 lg:col-span-2">
            <summary className="cursor-pointer font-semibold text-marinho">Editar dados da vaga</summary>
            <div className="mt-4">
              <VagaForm
                vaga={{ ...v, custo: v.custo === null ? null : Number(v.custo), salario_min: v.salario_min === null ? null : Number(v.salario_min), salario_max: v.salario_max === null ? null : Number(v.salario_max) }}
                areas={areas ?? []}
                cargos={cargos ?? []}
                desligamentos={((desls ?? []) as unknown as { id: string; data_desligamento: string; colaboradores: { nome: string } }[]).map((d) => ({ id: d.id, nome: `${d.colaboradores.nome} — saída ${dataBR(d.data_desligamento)}` }))}
              />
            </div>
          </details>
        )}
        <section className="cartao p-5">
          <h2 className="mb-3 font-semibold text-marinho">Histórico de status</h2>
          <ol className="space-y-2 text-sm">
            {(hist ?? []).map((h, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span>{STATUS_VAGA[h.status]}</span>
                <span className="text-texto-2">{new Date(h.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {ctx.podeEditar && (
        <div className="mt-8 border-t border-linha pt-4">
          <BotaoAcao action={excluirVaga.bind(null, v.id)} confirmar="Excluir esta vaga e todos os candidatos? Para manter o histórico, prefira cancelar.">
            Excluir vaga
          </BotaoAcao>
        </div>
      )}
    </>
  );
}
