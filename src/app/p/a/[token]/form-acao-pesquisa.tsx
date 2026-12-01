"use client";

import { startTransition, useActionState, useEffect, useSyncExternalStore } from "react";
import { CircleCheck } from "lucide-react";
import { Aviso } from "@/components/ui";
import { Escala } from "../../[token]/form-pesquisa";
import { avaliarAcao, type EstadoAcao } from "./actions";

// Conveniência por navegador: lembra que já respondeu (não é controle de segurança)
function jaRespondeu(token: string) {
  try {
    return localStorage.getItem(`acao-${token}`) === "1";
  } catch {
    return false;
  }
}

export function FormAcaoPesquisa({ token, empresa }: { token: string; empresa: string }) {
  const [state, action, pending] = useActionState<EstadoAcao, FormData>(avaliarAcao.bind(null, token), {});
  const respondida = useSyncExternalStore(() => () => {}, () => jaRespondeu(token), () => false);

  useEffect(() => {
    if (!state.enviada) return;
    try {
      localStorage.setItem(`acao-${token}`, "1");
    } catch {}
  }, [state.enviada, token]);

  if (state.enviada || respondida) {
    return (
      <div className="cartao p-8 text-center">
        <CircleCheck className="mx-auto mb-3 size-10 text-ok" aria-hidden />
        <p className="text-lg font-semibold text-marinho">Obrigado pela avaliação!</p>
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <p className="cartao p-4 text-sm text-texto-2">
        <b>Privacidade (LGPD):</b> avaliação anônima, usada pela {empresa} e pela talent.rh só para melhorar as próximas ações.
      </p>
      <fieldset className="cartao p-5">
        <legend className="sr-only">Nota</legend>
        <p className="mb-3 font-medium text-marinho">De 1 a 5, o que você achou?</p>
        <Escala nome="nota" de={1} ate={5} rotuloMin="1 · Não gostei" rotuloMax="5 · Adorei" />
      </fieldset>
      <div className="cartao p-5">
        <label htmlFor="comentario" className="mb-3 block font-medium text-marinho">Comentário <span className="font-normal text-texto-2">(opcional)</span></label>
        <textarea id="comentario" name="comentario" rows={3} maxLength={2000} className="campo" />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consentimento" required className="mt-0.5 size-5 accent-ardosia" />
        <span>Concordo com o uso da minha resposta para os fins descritos.</span>
      </label>
      {state.erro && <Aviso tipo="erro">{state.erro}</Aviso>}
      <button type="submit" disabled={pending} className="btn-primario h-12 w-full text-base">{pending ? "Enviando…" : "Enviar"}</button>
    </form>
  );
}
