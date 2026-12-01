"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { SeloStatus } from "@/components/ui";
import { dataBR, RESPONSAVEIS } from "@/lib/formato";
import { mudarTarefa } from "./actions";

export type Tarefa = {
  id: string;
  titulo: string;
  responsavel: string;
  tipo: string;
  prazo: string;
  status: string;
  concluida_em: string | null;
};

export function TarefaItem({
  tarefa,
  podeMudar,
  hoje,
  colaborador,
}: {
  tarefa: Tarefa;
  podeMudar: boolean;
  hoje: string;
  colaborador?: { nome: string; onboardingId: string };
}) {
  const [status, setOtimista] = useOptimistic(tarefa.status);
  const [erro, setErro] = useState("");
  const [, start] = useTransition();

  function mudar(novo: "pendente" | "concluida" | "nao_aplica") {
    setErro("");
    start(async () => {
      setOtimista(novo);
      const r = await mudarTarefa(tarefa.id, novo);
      if (r.erro) setErro(r.erro);
    });
  }

  const feita = status === "concluida";
  const naoAplica = status === "nao_aplica";
  const atrasada = status === "pendente" && tarefa.prazo < hoje;
  const hojeVence = status === "pendente" && tarefa.prazo === hoje;

  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-linha px-4 py-3 last:border-b-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={feita}
        aria-label={`${feita ? "Reabrir" : "Concluir"}: ${tarefa.titulo}`}
        disabled={!podeMudar || naoAplica}
        onClick={() => mudar(feita ? "pendente" : "concluida")}
        className={`flex size-5 shrink-0 items-center justify-center rounded border-2 transition ${
          feita ? "border-ok bg-ok text-white" : "border-nevoa bg-superficie hover:border-ardosia"
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {feita && <Check className="size-3.5" strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1">
        <p className={`text-sm ${feita || naoAplica ? "text-texto-2 line-through" : "font-medium text-marinho"}`}>
          {tarefa.titulo}
          {tarefa.tipo === "integracao" && <span className="ml-2 rounded bg-fundo px-1.5 py-0.5 text-[11px] font-normal text-texto-2 no-underline">integração</span>}
        </p>
        <p className="text-xs text-texto-2">
          {colaborador && (
            <>
              <Link href={`/onboarding/${colaborador.onboardingId}`} className="font-medium text-ardosia hover:underline">{colaborador.nome}</Link>
              {" · "}
            </>
          )}
          {RESPONSAVEIS[tarefa.responsavel]} · prazo {dataBR(tarefa.prazo)}
          {feita && tarefa.concluida_em && ` · concluída em ${dataBR(tarefa.concluida_em)}`}
        </p>
        {erro && <p role="alert" className="mt-1 text-xs text-critico">{erro}</p>}
      </div>

      {atrasada && <SeloStatus status="critico" texto="Atrasada" />}
      {hojeVence && <SeloStatus status="atencao" texto="Vence hoje" />}
      {naoAplica && <SeloStatus status="neutro" texto="Não se aplica" />}

      {podeMudar && status === "pendente" && (
        <button type="button" onClick={() => mudar("nao_aplica")} className="text-xs text-texto-2 hover:underline">
          Não se aplica
        </button>
      )}
      {podeMudar && naoAplica && (
        <button type="button" onClick={() => mudar("pendente")} className="text-xs text-texto-2 hover:underline">
          Desfazer
        </button>
      )}
    </li>
  );
}
