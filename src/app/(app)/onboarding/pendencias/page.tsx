import type { Metadata } from "next";
import Link from "next/link";
import { exigirEmpresa } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho, Vazio } from "@/components/ui";
import { RESPONSAVEIS } from "@/lib/formato";
import { TarefaItem, type Tarefa } from "../tarefa-item";

export const metadata: Metadata = { title: "Minhas pendências" };

export default async function PendenciasPage({ searchParams }: PageProps<"/onboarding/pendencias">) {
  const ctx = await exigirEmpresa();
  const sp = await searchParams;

  // Cada papel vê as tarefas pelas quais responde; RH/admin pode filtrar
  const padrao = ctx.papel === "gestor" ? ["gestor"] : ctx.papel === "socio" ? ["socios"] : ["rh", "ti"];
  const escolhido = typeof sp.resp === "string" && (sp.resp in RESPONSAVEIS || sp.resp === "todos") ? sp.resp : null;
  const responsaveis = ctx.podeEditar && escolhido ? (escolhido === "todos" ? Object.keys(RESPONSAVEIS) : [escolhido]) : padrao;

  const supabase = await createClient();
  const hoje = new Date().toISOString().slice(0, 10);
  const em7 = new Date(Date.parse(hoje) + 7 * 86_400_000).toISOString().slice(0, 10);

  const { data } = await supabase
    .from("onboarding_tarefas")
    .select("id, titulo, responsavel, tipo, prazo, status, concluida_em, onboarding_id, onboardings!inner(status, colaboradores(nome))")
    .eq("empresa_id", ctx.empresa.id)
    .eq("status", "pendente")
    .eq("onboardings.status", "em_andamento")
    .in("responsavel", responsaveis)
    .order("prazo")
    .limit(500);

  type Linha = Tarefa & { onboarding_id: string; onboardings: { colaboradores: { nome: string } } };
  const lista = (data ?? []) as unknown as Linha[];
  const grupos = [
    { titulo: "Atrasadas", itens: lista.filter((t) => t.prazo < hoje) },
    { titulo: "Hoje e próximos 7 dias", itens: lista.filter((t) => t.prazo >= hoje && t.prazo <= em7) },
    { titulo: "Mais adiante", itens: lista.filter((t) => t.prazo > em7) },
  ];

  const podeMudar = (t: Tarefa) =>
    ctx.podeEditar || (ctx.papel === "gestor" && t.responsavel === "gestor") || (ctx.papel === "socio" && t.responsavel === "socios");

  return (
    <>
      <Cabecalho
        titulo="Minhas pendências"
        descricao={`Tarefas de onboarding sob responsabilidade de: ${responsaveis.map((r) => RESPONSAVEIS[r]).join(", ")}`}
        acoes={<Link href="/onboarding" className="btn-secundario">Voltar</Link>}
      />

      {ctx.podeEditar && (
        <div className="mb-5 flex flex-wrap gap-2">
          {[["", "RH e TI"], ["gestor", "Gestores"], ["socios", "Sócios"], ["colaborador", "Colaborador"], ["todos", "Todas"]].map(([k, r]) => {
            const ativo = (escolhido ?? "") === k;
            return (
              <Link
                key={k}
                href={k ? `/onboarding/pendencias?resp=${k}` : "/onboarding/pendencias"}
                aria-current={ativo ? "true" : undefined}
                className={`rounded-full border px-3 py-1 text-sm ${ativo ? "border-ardosia bg-ardosia text-white" : "border-linha bg-superficie hover:border-nevoa"}`}
              >
                {r}
              </Link>
            );
          })}
        </div>
      )}

      {!lista.length ? (
        <Vazio titulo="Nenhuma pendência">Tudo em dia por aqui.</Vazio>
      ) : (
        <div className="space-y-5">
          {grupos.map((g) =>
            g.itens.length ? (
              <section key={g.titulo} className="cartao">
                <h2 className={`border-b border-linha px-4 py-2.5 text-sm font-semibold ${g.titulo === "Atrasadas" ? "text-critico" : "text-marinho"}`}>
                  {g.titulo} ({g.itens.length})
                </h2>
                <ul>
                  {g.itens.map((t) => (
                    <TarefaItem
                      key={t.id}
                      tarefa={t}
                      hoje={hoje}
                      podeMudar={podeMudar(t)}
                      colaborador={{ nome: t.onboardings.colaboradores.nome, onboardingId: t.onboarding_id }}
                    />
                  ))}
                </ul>
              </section>
            ) : null,
          )}
        </div>
      )}
    </>
  );
}
