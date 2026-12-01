"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { GripVertical, UserCheck, UserX, X } from "lucide-react";
import { Aviso, SeloStatus } from "@/components/ui";
import { ORIGENS, dataBR } from "@/lib/formato";
import { moverCandidato, encerrarCandidato, contratarCandidato, excluirCandidato } from "../actions";

export type Etapa = { id: string; nome: string; ordem: number; tipo: string };
export type Candidato = {
  id: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  origem: string;
  etapa_id: string | null;
  situacao: string;
  motivo_saida: string | null;
  data_contratacao: string | null;
};

type Dialogo =
  | { tipo: "encerrar"; cand: Candidato; situacao: "reprovado" | "desistiu" }
  | { tipo: "contratar"; cand: Candidato }
  | null;

export function Kanban({ etapas, candidatos, podeEditar }: { etapas: Etapa[]; candidatos: Candidato[]; podeEditar: boolean }) {
  // Movimento aparece na hora; se o servidor recusar, volta sozinho ao estado real
  const [lista, moverOtimista] = useOptimistic(candidatos, (atual, m: { id: string; etapa_id: string }) =>
    atual.map((c) => (c.id === m.id ? { ...c, etapa_id: m.etapa_id } : c)),
  );
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [msg, setMsg] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  const [pendente, start] = useTransition();

  const contratado = etapas.find((e) => e.tipo === "contratado");
  const ativos = lista.filter((c) => c.situacao === "ativo" || c.situacao === "contratado");
  const encerrados = lista.filter((c) => c.situacao === "reprovado" || c.situacao === "desistiu");

  function mover(cand: Candidato, etapa: Etapa) {
    if (cand.etapa_id === etapa.id) return;
    if (etapa.tipo === "contratado") return setDialogo({ tipo: "contratar", cand });
    setMsg(null);
    start(async () => {
      moverOtimista({ id: cand.id, etapa_id: etapa.id });
      const r = await moverCandidato(cand.id, etapa.id);
      if (r.erro) setMsg({ tipo: "erro", texto: r.erro });
    });
  }

  return (
    <div>
      {msg && <div className="mb-3"><Aviso tipo={msg.tipo}>{msg.texto}</Aviso></div>}

      <div className="flex gap-3 overflow-x-auto pb-3" aria-label="Funil de candidatos">
        {etapas.map((e) => {
          const daEtapa = ativos.filter((c) => c.etapa_id === e.id);
          return (
            <section
              key={e.id}
              aria-label={`${e.nome}: ${daEtapa.length} candidato(s)`}
              onDragOver={(ev) => {
                if (!podeEditar || !arrastando) return;
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                setSobre(null);
                const c = lista.find((x) => x.id === arrastando);
                setArrastando(null);
                if (c) mover(c, e);
              }}
              className={`flex w-64 shrink-0 flex-col rounded-lg border p-2 transition ${
                sobre === e.id ? "border-ardosia bg-nevoa/20" : "border-linha bg-fundo"
              }`}
            >
              <header className="mb-2 flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-marinho">{e.nome}</h3>
                <span className="rounded-full bg-superficie px-2 text-xs text-texto-2">{daEtapa.length}</span>
              </header>
              <div className="flex min-h-16 flex-col gap-2">
                {daEtapa.map((c) => (
                  <article
                    key={c.id}
                    draggable={podeEditar && c.situacao !== "contratado"}
                    onDragStart={() => setArrastando(c.id)}
                    onDragEnd={() => setArrastando(null)}
                    className={`rounded-md border border-linha bg-superficie p-2.5 text-sm shadow-sm ${
                      podeEditar && c.situacao !== "contratado" ? "cursor-grab active:cursor-grabbing" : ""
                    } ${arrastando === c.id ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-start gap-1">
                      {podeEditar && c.situacao !== "contratado" && <GripVertical aria-hidden className="mt-0.5 size-3.5 shrink-0 text-nevoa" />}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-marinho">{c.nome}</p>
                        <p className="text-xs text-texto-2">{ORIGENS[c.origem]}{c.email ? ` · ${c.email}` : ""}</p>
                        {c.situacao === "contratado" && (
                          <div className="mt-1.5"><SeloStatus status="ok" texto={`Admissão ${dataBR(c.data_contratacao)}`} /></div>
                        )}
                      </div>
                    </div>

                    {podeEditar && c.situacao === "ativo" && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-linha pt-2">
                        <label className="sr-only" htmlFor={`mover-${c.id}`}>Mover {c.nome} para</label>
                        <select
                          id={`mover-${c.id}`}
                          value={c.etapa_id ?? ""}
                          disabled={pendente}
                          onChange={(ev) => {
                            const destino = etapas.find((x) => x.id === ev.target.value);
                            if (destino) mover(c, destino);
                          }}
                          className="min-w-0 flex-1 rounded border border-linha bg-superficie px-1.5 py-1 text-xs"
                        >
                          {etapas.map((x) => <option key={x.id} value={x.id}>{x.tipo === "contratado" ? "Contratar…" : x.nome}</option>)}
                        </select>
                        <button type="button" title="Reprovar" aria-label={`Reprovar ${c.nome}`} onClick={() => setDialogo({ tipo: "encerrar", cand: c, situacao: "reprovado" })} className="rounded p-1 text-critico hover:bg-critico-bg">
                          <UserX className="size-4" />
                        </button>
                        {contratado && (
                          <button type="button" title="Contratar" aria-label={`Contratar ${c.nome}`} onClick={() => setDialogo({ tipo: "contratar", cand: c })} className="rounded p-1 text-ok hover:bg-ok-bg">
                            <UserCheck className="size-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {encerrados.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium text-ardosia">
            Reprovados e desistentes ({encerrados.length})
          </summary>
          <div className="cartao mt-2 overflow-x-auto">
            <table className="tabela">
              <thead><tr><th>Candidato</th><th>Etapa</th><th>Situação</th><th>Motivo</th><th /></tr></thead>
              <tbody>
                {encerrados.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.nome}</td>
                    <td className="text-texto-2">{etapas.find((e) => e.id === c.etapa_id)?.nome ?? "—"}</td>
                    <td>{c.situacao === "reprovado" ? "Reprovado" : "Desistiu"}</td>
                    <td className="text-texto-2">{c.motivo_saida}</td>
                    <td className="text-right whitespace-nowrap">
                      {podeEditar && (
                        <>
                          <button
                            type="button"
                            className="mr-3 text-xs text-ardosia hover:underline"
                            onClick={() => {
                              const e = etapas.find((x) => x.id === c.etapa_id) ?? etapas[0];
                              start(async () => {
                                const r = await moverCandidato(c.id, e.id);
                                if (r.erro) setMsg({ tipo: "erro", texto: r.erro });
                              });
                            }}
                          >
                            Reativar
                          </button>
                          <button
                            type="button"
                            className="text-xs text-critico hover:underline"
                            onClick={() => start(async () => { await excluirCandidato(c.id); })}
                          >
                            Excluir
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {dialogo && (
        <Modal titulo={dialogo.tipo === "contratar" ? `Contratar ${dialogo.cand.nome}` : `Encerrar ${dialogo.cand.nome}`} fechar={() => setDialogo(null)}>
          {dialogo.tipo === "contratar" ? (
            <FormContratar
              pendente={pendente}
              enviar={(data) =>
                start(async () => {
                  const r = await contratarCandidato(dialogo.cand.id, data);
                  if (r.erro) return setMsg({ tipo: "erro", texto: r.erro });
                  setDialogo(null);
                  setMsg({
                    tipo: "ok",
                    texto: `${dialogo.cand.nome} contratado(a): incluído(a) no cadastro de colaboradores e na trilha de onboarding.${r.vagaFechada ? " Todas as posições foram preenchidas: a vaga foi fechada." : ""}`,
                  });
                })
              }
            />
          ) : (
            <FormEncerrar
              situacaoInicial={dialogo.situacao}
              pendente={pendente}
              enviar={(situacao, motivo) =>
                start(async () => {
                  const r = await encerrarCandidato(dialogo.cand.id, situacao, motivo);
                  if (r.erro) return setMsg({ tipo: "erro", texto: r.erro });
                  setDialogo(null);
                })
              }
            />
          )}
        </Modal>
      )}
    </div>
  );
}

function Modal({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && fechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [fechar]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-marinho/50 p-4" onClick={fechar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} className="w-full max-w-md rounded-lg bg-superficie p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="font-semibold text-marinho">{titulo}</h2>
          <button type="button" onClick={fechar} aria-label="Fechar" className="text-texto-2 hover:text-marinho"><X className="size-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function FormContratar({ enviar, pendente }: { enviar: (data: string) => void; pendente: boolean }) {
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  return (
    <form onSubmit={(e) => { e.preventDefault(); enviar(data); }}>
      <label className="rotulo" htmlFor="admissao">Data de admissão</label>
      <input id="admissao" type="date" required autoFocus value={data} onChange={(e) => setData(e.target.value)} className="campo" />
      <p className="mt-2 text-xs text-texto-2">O colaborador será criado com cargo, área e gestor da vaga e entrará automaticamente na trilha de onboarding.</p>
      <button disabled={pendente} className="btn-primario mt-4 w-full">{pendente ? "Contratando…" : "Confirmar contratação"}</button>
    </form>
  );
}

function FormEncerrar({
  situacaoInicial,
  enviar,
  pendente,
}: {
  situacaoInicial: "reprovado" | "desistiu";
  enviar: (s: "reprovado" | "desistiu", motivo: string) => void;
  pendente: boolean;
}) {
  const [situacao, setSituacao] = useState(situacaoInicial);
  const [motivo, setMotivo] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); enviar(situacao, motivo); }}>
      <fieldset className="mb-3 flex gap-2">
        <legend className="rotulo">Situação</legend>
        {(["reprovado", "desistiu"] as const).map((s) => (
          <label key={s} className="flex flex-1 cursor-pointer items-center gap-2 rounded-md border border-linha px-3 py-2 text-sm has-checked:border-ardosia has-checked:bg-fundo">
            <input type="radio" name="situacao" checked={situacao === s} onChange={() => setSituacao(s)} className="accent-ardosia" />
            {s === "reprovado" ? "Reprovado pela empresa" : "Desistiu"}
          </label>
        ))}
      </fieldset>
      <label className="rotulo" htmlFor="motivo">Motivo</label>
      <textarea id="motivo" required autoFocus rows={3} value={motivo} onChange={(e) => setMotivo(e.target.value)} className="campo" placeholder="Ex.: pretensão salarial acima da faixa" />
      <button disabled={pendente} className="btn-primario mt-4 w-full">{pendente ? "Salvando…" : "Confirmar"}</button>
    </form>
  );
}
