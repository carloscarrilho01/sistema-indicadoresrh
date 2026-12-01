"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Aviso } from "./ui";

export type Resultado = { erro?: string; ok?: string; chave?: number };
export type Acao = (prev: Resultado, formData: FormData) => Promise<Resultado>;

/** Formulário ligado a uma Server Action, com mensagem de erro/sucesso e limpeza após sucesso. */
export function FormAcao({
  action,
  children,
  botao = "Salvar",
  className = "",
  limparAoSalvar = true,
  botaoClasse = "btn-primario",
}: {
  action: Acao;
  children: ReactNode;
  botao?: string;
  className?: string;
  limparAoSalvar?: boolean;
  botaoClasse?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && limparAoSalvar) ref.current?.reset();
  }, [state, limparAoSalvar]);

  // Envio manual para o React não limpar os campos quando há erro
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  return (
    <form ref={ref} onSubmit={onSubmit} className={className}>
      {children}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={botaoClasse}>
          {pending ? "Salvando…" : botao}
        </button>
      </div>
      {state.erro && <div className="mt-3"><Aviso tipo="erro">{state.erro}</Aviso></div>}
      {state.ok && <div className="mt-3"><Aviso tipo="ok">{state.ok}</Aviso></div>}
    </form>
  );
}

/** Botão pequeno que dispara uma action (ex.: excluir), com confirmação nativa opcional. */
export function BotaoAcao({
  action,
  children,
  confirmar,
  className = "text-xs text-critico hover:underline",
}: {
  action: () => Promise<unknown>;
  children: ReactNode;
  confirmar?: string;
  className?: string;
}) {
  return (
    <form
      action={async () => {
        await action();
      }}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
      className="inline"
    >
      <button type="submit" className={className}>{children}</button>
    </form>
  );
}
