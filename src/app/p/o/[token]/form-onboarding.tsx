"use client";

import { startTransition, useActionState } from "react";
import { CircleCheck } from "lucide-react";
import { Aviso } from "@/components/ui";
import { Escala } from "../../[token]/form-pesquisa";
import { enviarPesquisaOnboarding, type EstadoOB } from "./actions";

const PERGUNTAS: [string, string][] = [
  ["nota_clareza", "Está claro o que se espera do seu papel?"],
  ["nota_apoio_gestor", "Como você avalia o apoio do seu gestor?"],
  ["nota_acolhimento", "Como foi o acolhimento do time?"],
  ["nota_ferramentas", "Suas ferramentas e acessos estavam prontos?"],
  ["nota_pertencimento", "Você se sente parte da equipe?"],
];

export function FormOnboarding({ token, empresa, marco, anonima, nome }: { token: string; empresa: string; marco: number; anonima: boolean; nome: string }) {
  const [state, action, pending] = useActionState<EstadoOB, FormData>(enviarPesquisaOnboarding.bind(null, token), {});

  if (state.enviada) {
    return (
      <div className="cartao p-8 text-center">
        <CircleCheck className="mx-auto mb-3 size-10 text-ok" aria-hidden />
        <p className="text-lg font-semibold text-marinho">Obrigado, {nome}!</p>
        <p className="mt-2 text-sm text-texto-2">Sua resposta ajuda a {empresa} a receber cada vez melhor quem chega.</p>
      </div>
    );
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <div className="cartao p-5 text-sm text-texto-2">
        <p className="mb-2 text-base text-marinho">Olá, {nome}! São 5 perguntas rápidas sobre seus primeiros {marco} dias.</p>
        <p className="mb-2">
          <b>Privacidade (LGPD):</b> as respostas são usadas pela {empresa} e pela consultoria talent.rh só para melhorar a
          integração de novos colaboradores. Os resultados aparecem de forma agregada, a partir de 3 respostas, e seu
          gestor nunca vê respostas individuais.
        </p>
        <p>{anonima ? "Esta pesquisa é anônima." : "Esta pesquisa é identificada apenas para o RH."}</p>
      </div>

      <fieldset className="cartao space-y-5 p-5">
        <legend className="sr-only">Notas de 1 a 5</legend>
        {PERGUNTAS.map(([campo, texto], i) => (
          <div key={campo}>
            <p className="mb-2 text-sm font-medium text-marinho">{i + 1}. {texto}</p>
            <Escala nome={campo} de={1} ate={5} rotuloMin="1 · Nada" rotuloMax="5 · Totalmente" />
          </div>
        ))}
      </fieldset>

      <div className="cartao p-5">
        <label htmlFor="comentario" className="mb-3 block font-medium text-marinho">
          6. O que poderia ter sido melhor? <span className="font-normal text-texto-2">(opcional)</span>
        </label>
        <textarea id="comentario" name="comentario" rows={4} maxLength={4000} className="campo" />
      </div>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consentimento" required className="mt-0.5 size-5 accent-ardosia" />
        <span>Li o aviso de privacidade e concordo com o uso das minhas respostas para os fins descritos.</span>
      </label>

      {state.erro && <Aviso tipo="erro">{state.erro}</Aviso>}

      <button type="submit" disabled={pending} className="btn-primario h-12 w-full text-base">
        {pending ? "Enviando…" : "Enviar respostas"}
      </button>
    </form>
  );
}
