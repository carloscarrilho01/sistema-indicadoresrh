import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText } from "lucide-react";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, SeloStatus, Aviso, type Status } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { CopiarLink } from "@/components/copiar-link";
import { dataBR, num, pct, reais, CATEGORIAS_ACAO, STATUS_ACAO, CANAIS } from "@/lib/formato";
import { diasEntre } from "@/lib/indicadores/turnover";
import { origem } from "@/lib/origem";
import { AcaoForm } from "../acao-form";
import { mudarStatusAcao, registrarRealizacao, excluirAcao, enviarAnexos, excluirAnexo } from "../actions";

export const metadata: Metadata = { title: "Ação de endomarketing" };

export default async function AcaoPage({ params }: PageProps<"/endomarketing/[id]">) {
  const { id } = await params;
  const ctx = await exigirEmpresa();
  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: a }, { data: anexos }, { data: sat }, respRes, areasRes] = await Promise.all([
    supabase.from("acoes_endomarketing").select("*, areas(nome)").eq("id", id).eq("empresa_id", eid).maybeSingle(),
    supabase.from("anexos_acao").select("id, caminho, nome, tipo, tamanho").eq("acao_id", id).order("created_at"),
    supabase.rpc("satisfacao_acoes", { p_empresa: eid }),
    ctx.podeEditar ? supabase.from("respostas_acao").select("nota, comentario, created_at").eq("acao_id", id).order("created_at", { ascending: false }) : Promise.resolve({ data: [] }),
    ctx.podeEditar ? supabase.from("areas").select("id, nome").eq("empresa_id", eid).order("nome") : Promise.resolve({ data: [] }),
  ]);
  if (!a) notFound();

  // Links temporários (1 h) para fotos e materiais no Storage privado
  const caminhos = (anexos ?? []).map((x) => x.caminho);
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("endomarketing").createSignedUrls(caminhos, 3600)
    : { data: [] };
  const url = new Map((assinadas ?? []).map((s) => [s.path, s.signedUrl]));

  const hoje = new Date().toISOString().slice(0, 10);
  const s = ((sat ?? []) as { acao_id: string; respostas: number; media: number | null }[]).find((x) => x.acao_id === id);
  const respostas = (respRes.data ?? []) as { nota: number; comentario: string | null; created_at: string }[];
  const comentarios = respostas.filter((r) => r.comentario);
  const linkPesquisa = `${await origem()}/p/a/${a.token_pesquisa}`;
  const adesao = a.publico_alvo && a.participantes !== null ? (a.participantes / a.publico_alvo) * 100 : null;
  const pendente = a.status === "planejada" || a.status === "em_preparacao";
  const sel: { s: Status; t: string } =
    a.status === "realizada" ? { s: "ok", t: "Realizada" }
    : a.status === "cancelada" ? { s: "neutro", t: "Cancelada" }
    : a.data < hoje ? { s: "critico", t: `${STATUS_ACAO[a.status]} · data passou` }
    : { s: a.status === "em_preparacao" ? "atencao" : "neutro", t: STATUS_ACAO[a.status] };

  const publico = a.publico === "area" ? `Área ${(a.areas as { nome: string } | null)?.nome ?? ""}` : a.publico === "grupo" ? a.grupo_descricao ?? "Grupo" : "Todos";

  return (
    <>
      <Cabecalho
        titulo={a.titulo}
        descricao={`${dataBR(a.data)} · ${CATEGORIAS_ACAO[a.categoria]} · ${CANAIS[a.canal]} · público: ${publico}${a.responsavel ? ` · resp. ${a.responsavel}` : ""}`}
        acoes={
          <>
            {ctx.podeEditar && a.status === "planejada" && (
              <BotaoAcao action={mudarStatusAcao.bind(null, a.id, "em_preparacao")} className="btn-secundario">Em preparação</BotaoAcao>
            )}
            {ctx.podeEditar && pendente && (
              <BotaoAcao action={mudarStatusAcao.bind(null, a.id, "cancelada")} confirmar="Cancelar esta ação?" className="btn-secundario">Cancelar</BotaoAcao>
            )}
            {ctx.podeEditar && a.status === "cancelada" && (
              <BotaoAcao action={mudarStatusAcao.bind(null, a.id, "planejada")} className="btn-secundario">Reabrir</BotaoAcao>
            )}
            <Link href={`/endomarketing?mes=${a.data.slice(0, 7)}`} className="btn-secundario">Calendário</Link>
          </>
        }
      />

      {pendente && a.data >= hoje && diasEntre(hoje, a.data) <= a.lembrete_dias && (
        <div className="mb-4"><Aviso>Lembrete: a ação acontece {diasEntre(hoje, a.data) === 0 ? "hoje" : `em ${diasEntre(hoje, a.data)} dia(s)`}.</Aviso></div>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="cartao p-4"><p className="text-xs text-texto-2 uppercase">Status</p><div className="mt-2"><SeloStatus status={sel.s} texto={sel.t} /></div></div>
        <div className="cartao p-4"><p className="text-xs text-texto-2 uppercase">Adesão</p><p className="mt-1 text-xl font-semibold text-marinho">{pct(adesao, 0)}</p><p className="text-xs text-texto-2">{a.participantes ?? "—"} de {a.publico_alvo ?? "—"}</p></div>
        <div className="cartao p-4"><p className="text-xs text-texto-2 uppercase">Orçamento</p><p className="mt-1 text-xl font-semibold text-marinho">{reais(a.orcamento_realizado)}</p><p className="text-xs text-texto-2">previsto {reais(a.orcamento_previsto)}</p></div>
        <div className="cartao p-4"><p className="text-xs text-texto-2 uppercase">Satisfação (1–5)</p><p className="mt-1 text-xl font-semibold text-marinho">{s?.media ? num(Number(s.media), 1) : "—"}</p><p className="text-xs text-texto-2">{s ? `${s.respostas} resposta(s)` : "sem respostas"}{s && !s.media ? " — mínimo 3" : ""}</p></div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {ctx.podeEditar && a.status !== "cancelada" && (
          <section className="cartao p-5">
            <h2 className="mb-1 font-semibold text-marinho">{a.status === "realizada" ? "Resultado da ação" : "Registrar realização"}</h2>
            <p className="mb-4 text-sm text-texto-2">Informe quantas pessoas participaram e o custo final.</p>
            <FormAcao action={registrarRealizacao.bind(null, a.id)} limparAoSalvar={false} botao={a.status === "realizada" ? "Atualizar" : "Marcar como realizada"}>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="rotulo" htmlFor="r-part">Participantes</label>
                  <input id="r-part" name="participantes" type="number" min={0} required defaultValue={a.participantes ?? ""} className="campo" />
                </div>
                <div>
                  <label className="rotulo" htmlFor="r-custo">Custo realizado (R$)</label>
                  <input id="r-custo" name="orcamento_realizado" inputMode="decimal" defaultValue={a.orcamento_realizado ?? ""} className="campo" />
                </div>
              </div>
            </FormAcao>
          </section>
        )}

        {ctx.podeEditar && a.status !== "cancelada" && (
          <section className="cartao p-5">
            <h2 className="mb-1 font-semibold text-marinho">Pesquisa rápida pós-ação</h2>
            <p className="mb-4 text-sm text-texto-2">
              Um link para todos os participantes (anônimo, nota de 1 a 5 + comentário). Abre no dia da ação e fica disponível por 30 dias.
            </p>
            <input readOnly value={linkPesquisa} className="campo mb-3 font-mono text-xs" aria-label="Link da pesquisa" />
            <CopiarLink
              url={linkPesquisa}
              assunto={`Como foi "${a.titulo}"?`}
              mensagem={`Obrigado por participar de "${a.titulo}"! Conta pra gente o que achou (leva 30 segundos): ${linkPesquisa}`}
            />
            {comentarios.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-sm font-medium text-marinho">Comentários ({comentarios.length}) — visíveis só para o RH</p>
                <ul className="max-h-56 space-y-2 overflow-y-auto text-sm">
                  {comentarios.map((c, i) => (
                    <li key={i} className="rounded-md bg-fundo px-3 py-2"><b>{c.nota}/5</b> · {c.comentario}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        <section className="cartao p-5 lg:col-span-2">
          <h2 className="mb-1 font-semibold text-marinho">Fotos e materiais</h2>
          <p className="mb-4 text-sm text-texto-2">Histórico da ação. Imagens, PDF, PowerPoint ou Word — até 10 MB por arquivo.</p>
          {anexos?.length ? (
            <ul className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {anexos.map((x) => {
                const u = url.get(x.caminho);
                const imagem = x.tipo?.startsWith("image/");
                return (
                  <li key={x.id} className="overflow-hidden rounded-md border border-linha">
                    <a href={u ?? undefined} target="_blank" rel="noopener noreferrer" className="block aspect-square bg-fundo">
                      {imagem && u ? (
                        // eslint-disable-next-line @next/next/no-img-element -- URL assinada temporária do Storage
                        <img src={u} alt={x.nome} className="size-full object-cover" loading="lazy" />
                      ) : (
                        <span className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-xs text-texto-2">
                          <FileText className="size-8" aria-hidden />{x.nome}
                        </span>
                      )}
                    </a>
                    <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-xs">
                      <span className="truncate" title={x.nome}>{x.nome}</span>
                      {ctx.podeEditar && <BotaoAcao action={excluirAnexo.bind(null, x.id)} confirmar={`Excluir "${x.nome}"?`}>Excluir</BotaoAcao>}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mb-4 text-sm text-texto-2">Nenhum arquivo ainda.</p>
          )}
          {ctx.podeEditar && (
            <FormAcao action={enviarAnexos.bind(null, a.id)} botao="Enviar arquivos" botaoClasse="btn-secundario">
              <label className="rotulo" htmlFor="arquivos">Arquivos</label>
              <input
                id="arquivos"
                name="arquivos"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.pptx,.docx"
                className="block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ardosia file:px-3 file:py-2 file:text-white"
              />
            </FormAcao>
          )}
        </section>

        {ctx.podeEditar && (
          <details className="cartao p-5 lg:col-span-2">
            <summary className="cursor-pointer font-semibold text-marinho">Editar dados da ação</summary>
            <div className="mt-4">
              <AcaoForm
                acao={{
                  ...a,
                  orcamento_previsto: a.orcamento_previsto === null ? null : Number(a.orcamento_previsto),
                  orcamento_realizado: a.orcamento_realizado === null ? null : Number(a.orcamento_realizado),
                }}
                areas={areasRes.data ?? []}
              />
            </div>
          </details>
        )}
      </div>

      {ctx.podeEditar && (
        <div className="mt-8 border-t border-linha pt-4">
          <BotaoAcao action={excluirAcao.bind(null, a.id)} confirmar="Excluir a ação, as respostas e os arquivos? Para manter o histórico, prefira cancelar.">
            Excluir ação
          </BotaoAcao>
        </div>
      )}
    </>
  );
}
