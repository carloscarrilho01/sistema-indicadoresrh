import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-marinho px-4">
      {/* Elemento gráfico de capa: quartos de círculo em azul-ardósia (só em telas de capa) */}
      <div aria-hidden className="absolute -top-40 -left-40 size-96 rounded-full bg-ardosia/50" />
      <div aria-hidden className="absolute -right-32 -bottom-32 size-80 rounded-full bg-ardosia/40" />

      <div className="relative w-full max-w-sm">
        <h1 className="mb-1 text-center font-serif text-4xl font-semibold text-white">
          Indicadores de RH
        </h1>
        <p className="mb-8 text-center text-sm text-nevoa">talent.rh</p>
        <LoginForm />
      </div>
    </main>
  );
}
