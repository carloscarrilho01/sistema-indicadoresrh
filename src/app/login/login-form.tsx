"use client";

import { useActionState } from "react";
import { entrar } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(entrar, {});

  return (
    <form action={action} className="rounded-lg bg-superficie p-6 shadow-xl">
      <div className="mb-4">
        <label htmlFor="email" className="rotulo">E-mail</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="campo" />
      </div>
      <div className="mb-5">
        <label htmlFor="senha" className="rotulo">Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required className="campo" />
      </div>
      {state.erro && (
        <p role="alert" className="mb-4 rounded-md bg-critico-bg px-3 py-2 text-sm text-critico">
          ⚠ {state.erro}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primario w-full">
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
