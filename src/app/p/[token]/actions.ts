"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { MOTIVOS_SAIDA } from "@/lib/formato";

const nota = z.coerce.number().int().min(1).max(5);

const Esquema = z.object({
  motivo_principal: z.enum(Object.keys(MOTIVOS_SAIDA) as [string, ...string[]], { message: "Escolha o motivo principal." }),
  nota_lideranca: nota,
  nota_remuneracao: nota,
  nota_desenvolvimento: nota,
  nota_ambiente: nota,
  nota_comunicacao: nota,
  nota_onboarding: nota,
  enps: z.coerce.number().int().min(0).max(10),
  voltaria: z.enum(["sim", "talvez", "nao"]),
  o_que_evitaria: z.string().max(4000).optional().default(""),
  consentimento: z.literal("on", { message: "É preciso concordar com o uso das respostas." }),
});

export type EstadoPesquisa = { erro?: string; enviada?: boolean };

export async function enviarPesquisa(token: string, _p: EstadoPesquisa, fd: FormData): Promise<EstadoPesquisa> {
  const parsed = Esquema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    const primeiro = parsed.error.issues[0];
    const campo = String(primeiro.path[0] ?? "");
    if (campo === "motivo_principal" || campo === "consentimento") return { erro: primeiro.message };
    return { erro: "Responda todas as perguntas de nota antes de enviar." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("responder_pesquisa_desligamento", {
    p_token: token,
    p: { ...parsed.data, consentimento: true },
  });
  if (error) return { erro: "Não foi possível enviar agora. Tente novamente em instantes." };
  if (data === "respondida") return { erro: "Esta pesquisa já foi respondida." };
  if (data === "expirada") return { erro: "Este link expirou. Peça um novo ao RH." };
  if (data !== "ok") return { erro: "Link inválido." };
  return { enviada: true };
}
