import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Aviso } from "@/components/ui";
import { FormAcao, BotaoAcao } from "@/components/form-acao";
import { dataBR, TIPOS_DESLIGAMENTO, MOTIVOS_SAIDA, DIMENSOES } from "@/lib/formato";
import { diasEntre } from "@/lib/indicadores/turnover";
import { SeloPesquisa, situacaoPesquisa } from "../selo-pesquisa";
import { LinkPesquisa } from "./link-pesquisa";
import { salvarNotas, salvarMotivo, renovarLink, marcarLembrete, excluirDesligamento } from "../actions";

export const metadata: Metadata = { title: "Desligamento" };

export default async function DesligamentoPage({ params }: PageProps<"/desligamentos/[id]">) {
  const { id } = await params;
  const ctx = await exigirEdicao();
  const supabase = await createClient();

  const [{ data: d }, { data: conv }, { data: entrevista }, { data: resposta }, { data: vagaSubst }] = await Promise.all([
    supabase
      .from("desligamentos")
      .select("id, tipo, data_desligamento, motivo_rh, colaborador_id, colaboradores(nome, email, data_admissao, gestor_nome, areas(nome), cargos(nome))")
      .eq("id", id)
      .eq("empresa_id", ctx.empresa.id)
      .maybeSingle(),
    supabase.from("convites_desligamento").select("token, anonima, expira_em, enviado_em, respondido_em, lembrete_enviado_em").eq("desligamento_id", id).maybeSingle(),
    supabase.from("entrevistas_desligamento").select("notas").eq("desligamento_id", id).maybeSingle(),
    supabase.from("respostas_desligamento").select("*").eq("desligamento_id", id).maybeSingle(),
    supabase.from("vagas").select("id, status").eq("desligamento_id", id).limit(1).maybeSingle(),
  ]);
  if (!d) notFound();

  const c = d.colaboradores as unknown as {
    nome: string;
    email: string | null;
    data_admissao: string;
    gestor_nome: string | null;
    areas: { nome: string } | null;
    cargos: { nome: string } | null;
  };

  // LGPD: registra quem viu respostas identificadas
  if (resposta) {
    await supabase.from("registro_acesso").insert({
      empresa_id: ctx.empresa.id,
      usuario_id: ctx.usuarioId,
      acao: "visualizou",
      recurso: `resposta_desligamento:${resposta.id}`,
    });
  }

  const h = await headers();
  const origem = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const situacao = situacaoPesquisa(conv ?? null);
  const meses = Math.floor(diasEntre(c.data_admissao, d.data_desligamento) / 30.44);

  return (
    <>
      <Cabecalho
        titulo={c.nome}
        descricao={`${c.cargos?.nome ?? "Sem cargo"} · ${c.areas?.nome ?? "Sem área"} · ${meses} meses de casa`}
        acoes={
          <>
            {vagaSubst ? (
              <Link href={`/vagas/${vagaSubst.id}`} className="btn-secundario">Ver vaga de substituição</Link>
            ) : (
              <Link href={`/vagas/nova?desligamento=${d.id}`} className="btn-primario">Abrir vaga de substituição</Link>
            )}
            <Link href="/desligamentos" className="btn-secundario">Voltar</Link>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="cartao p-5">
          <h2 className="mb-4 font-semibold text-marinho">Dados da saída</h2>
          <dl className="mb-5 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-texto-2">Admissão</dt><dd className="font-medium">{dataBR(c.data_admissao)}</dd></div>
            <div><dt className="text-texto-2">Saída</dt><dd className="font-medium">{dataBR(d.data_desligamento)}</dd></div>
            <div><dt className="text-texto-2">Gestor</dt><dd className="font-medium">{c.gestor_nome ?? "—"}</dd></div>
            <div><dt className="text-texto-2">E-mail</dt><dd className="font-medium break-all">{c.email ?? "—"}</dd></div>
          </dl>
          <FormAcao action={salvarMotivo.bind(null, d.id)} limparAoSalvar={false} botao="Atualizar" botaoClasse="btn-secundario">
            <label className="rotulo" htmlFor="tipo">Tipo</label>
            <select id="tipo" name="tipo" defaultValue={d.tipo} className="campo mb-3">
              {Object.entries(TIPOS_DESLIGAMENTO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
            <label className="rotulo" htmlFor="motivo_rh">Motivo informado pelo RH</label>
            <textarea id="motivo_rh" name="motivo_rh" rows={3} defaultValue={d.motivo_rh ?? ""} className="campo" />
          </FormAcao>
        </section>

        <section className="cartao p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-semibold text-marinho">Pesquisa de desligamento</h2>
            <SeloPesquisa situacao={situacao} />
          </div>

          {conv && !conv.respondido_em && situacao !== "expirada" && (
            <>
              <LinkPesquisa url={`${origem}/p/${conv.token}`} nome={c.nome} email={c.email} empresa={ctx.empresa.nome} />
              <p className="mt-3 text-xs text-texto-2">
                {conv.anonima ? "Anônima" : "Identificada"} · válida até {dataBR(conv.expira_em)}
                {conv.lembrete_enviado_em && ` · lembrete enviado em ${dataBR(conv.lembrete_enviado_em)}`}
              </p>
              {situacao === "lembrar" && (
                <div className="mt-4">
                  <Aviso>
                    Já se passaram 3 dias sem resposta. Reenvie o link e marque o lembrete como enviado.
                    <div className="mt-2">
                      <BotaoAcao action={marcarLembrete.bind(null, d.id)} className="btn-secundario">Marcar lembrete como enviado</BotaoAcao>
                    </div>
                  </Aviso>
                </div>
              )}
            </>
          )}

          {(situacao === "expirada" || situacao === "sem_link") && (
            <div className="space-y-3">
              <Aviso>O link {situacao === "expirada" ? "expirou" : "não foi gerado"} sem resposta.</Aviso>
              <BotaoAcao action={renovarLink.bind(null, d.id)} className="btn-primario">Gerar novo link</BotaoAcao>
            </div>
          )}

          {conv?.respondido_em && (
            <>
              <p className="mb-3 text-sm text-texto-2">Respondida em {dataBR(conv.respondido_em)}.</p>
              {resposta ? (
                <dl className="space-y-2 text-sm">
                  <div><dt className="inline text-texto-2">Motivo principal: </dt><dd className="inline font-medium">{MOTIVOS_SAIDA[resposta.motivo_principal] ?? resposta.motivo_principal}</dd></div>
                  <div><dt className="inline text-texto-2">eNPS: </dt><dd className="inline font-medium">{resposta.enps}/10</dd></div>
                  <div><dt className="inline text-texto-2">Voltaria: </dt><dd className="inline font-medium">{({ sim: "Sim", talvez: "Talvez", nao: "Não" } as Record<string, string>)[resposta.voltaria]}</dd></div>
                  <div className="grid grid-cols-2 gap-1 pt-2">
                    {Object.entries(DIMENSOES).map(([k, r]) => (
                      <div key={k}><span className="text-texto-2">{r}:</span> <b>{resposta[`nota_${k}`]}</b>/5</div>
                    ))}
                  </div>
                  {resposta.o_que_evitaria && (
                    <div className="pt-2"><dt className="text-texto-2">O que poderia ter evitado a saída:</dt><dd className="mt-1 rounded-md bg-fundo p-3">{resposta.o_que_evitaria}</dd></div>
                  )}
                </dl>
              ) : (
                <Aviso>Pesquisa anônima: a resposta entra nos indicadores, mas não fica ligada a este nome.</Aviso>
              )}
            </>
          )}
        </section>

        <section className="cartao p-5 lg:col-span-2">
          <h2 className="mb-1 font-semibold text-marinho">Notas da entrevista de desligamento</h2>
          <p className="mb-3 text-sm text-texto-2">Opcional. Visível só para o RH — nunca aparece para gestores.</p>
          <FormAcao action={salvarNotas.bind(null, d.id)} limparAoSalvar={false} botao="Salvar notas">
            <textarea name="notas" rows={6} defaultValue={entrevista?.notas ?? ""} className="campo" aria-label="Notas da entrevista" />
          </FormAcao>
        </section>
      </div>

      <div className="mt-8 border-t border-linha pt-4">
        <BotaoAcao
          action={excluirDesligamento.bind(null, d.id)}
          confirmar="Excluir este desligamento? O colaborador volta a ficar ativo e o link da pesquisa é apagado."
        >
          Excluir registro (lançado por engano)
        </BotaoAcao>
      </div>
    </>
  );
}
