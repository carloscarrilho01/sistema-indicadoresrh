"use client";

import { startTransition, useActionState } from "react";
import { CircleCheck } from "lucide-react";
import { Aviso } from "@/components/ui";
import { MOTIVOS_SAIDA, DIMENSOES } from "@/lib/formato";
import { enviarPesquisa, type EstadoPesquisa } from "./actions";

export function Escala({ nome, de, ate, rotuloMin, rotuloMax }: { nome: string; de: number; ate: number; rotuloMin: string; rotuloMax: string }) {
  const valores = Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  return (
    <div>
      <div className="flex gap-1">
        {valores.map((v) => (
          <label key={v} className="flex-1">
            <input type="radio" name={nome} value={v} required className="peer sr-only" />
            <span className="flex h-11 cursor-pointer items-center justify-center rounded-md border border-linha bg-superficie text-sm font-medium transition peer-checked:border-ardosia peer-checked:bg-ardosia peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-aco">
              {v}
            </span>
          </label>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-texto-2">
        <span>{rotuloMin}</span>
        <span>{rotuloMax}</span>
      </div>
    </div>
  );
}

export function FormPesquisa({ token, empresa, anonima, nome }: { token: string; empresa: string; anonima: boolean; nome: string | null }) {
  const [state, action, pending] = useActionState<EstadoPesquisa, FormData>(enviarPesquisa.bind(null, token), {});

  if (state.enviada) {
    return (
      <div className="cartao p-8 text-center">
        <CircleCheck className="mx-auto mb-3 size-10 text-ok" aria-hidden />
        <p className="text-lg font-semibold text-marinho">Obrigado pela sua resposta!</p>
        <p className="mt-2 text-sm text-texto-2">Sua opinião ajuda a {empresa} a melhorar. Boa sorte na próxima etapa.</p>
      </div>
    );
  }

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault(); // envio manual: não perde as respostas se houver erro
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <div className="cartao p-5 text-sm text-texto-2">
        <p className="mb-2 text-base text-marinho">
          {nome ? `Olá, ${nome}!` : "Olá!"} Leva cerca de 5 minutos.
        </p>
        <p className="mb-2">
          <b>Privacidade (LGPD):</b> suas respostas serão usadas pela {empresa} e pela consultoria talent.rh apenas para
          melhorar a experiência de quem trabalha na empresa. Os resultados são mostrados de forma agregada, só quando há
          pelo menos 3 respostas no recorte, e comentários abertos são lidos apenas pelo RH.
        </p>
        <p>
          {anonima
            ? "Esta pesquisa é anônima: suas respostas não ficam ligadas ao seu nome."
            : "Esta pesquisa é identificada: o RH poderá ver suas respostas junto ao seu nome."}
        </p>
      </div>

      <fieldset className="cartao p-5">
        <legend className="sr-only">Motivo principal</legend>
        <p className="mb-3 font-medium text-marinho">1. Qual o principal motivo da sua saída?</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(MOTIVOS_SAIDA).map(([v, r]) => (
            <label key={v} className="flex cursor-pointer items-center gap-2 rounded-md border border-linha px-3 py-2.5 text-sm has-checked:border-ardosia has-checked:bg-fundo">
              <input type="radio" name="motivo_principal" value={v} required className="size-4 accent-ardosia" />
              {r}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="cartao space-y-5 p-5">
        <legend className="sr-only">Notas por dimensão</legend>
        <p className="font-medium text-marinho">2. De 1 a 5, como você avalia:</p>
        {Object.entries(DIMENSOES).map(([k, r]) => (
          <div key={k}>
            <p className="mb-2 text-sm font-medium">{r}</p>
            <Escala nome={`nota_${k}`} de={1} ate={5} rotuloMin="1 · Muito ruim" rotuloMax="5 · Excelente" />
          </div>
        ))}
      </fieldset>

      <fieldset className="cartao p-5">
        <legend className="sr-only">eNPS</legend>
        <p className="mb-3 font-medium text-marinho">3. De 0 a 10, quanto você recomendaria a empresa para trabalhar?</p>
        <Escala nome="enps" de={0} ate={10} rotuloMin="0 · Nada provável" rotuloMax="10 · Muito provável" />
      </fieldset>

      <fieldset className="cartao p-5">
        <legend className="sr-only">Voltaria</legend>
        <p className="mb-3 font-medium text-marinho">4. Você voltaria a trabalhar aqui?</p>
        <div className="flex gap-2">
          {[["sim", "Sim"], ["talvez", "Talvez"], ["nao", "Não"]].map(([v, r]) => (
            <label key={v} className="flex-1">
              <input type="radio" name="voltaria" value={v} required className="peer sr-only" />
              <span className="flex h-11 cursor-pointer items-center justify-center rounded-md border border-linha text-sm font-medium peer-checked:border-ardosia peer-checked:bg-ardosia peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-aco">
                {r}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="cartao p-5">
        <label htmlFor="o_que_evitaria" className="mb-3 block font-medium text-marinho">
          5. O que poderia ter evitado sua saída? <span className="font-normal text-texto-2">(opcional)</span>
        </label>
        <textarea id="o_que_evitaria" name="o_que_evitaria" rows={4} maxLength={4000} className="campo" />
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
