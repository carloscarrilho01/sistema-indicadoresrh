"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const nota = z.coerce.number().int().min(1).max(5);
const Esquema = z.object({
  nota_clareza: nota,
  nota_apoio_gestor: nota,
  nota_acolhimento: nota,
  nota_ferramentas: nota,
  nota_pertencimento: nota,
  comentario: z.string().max(4000).optional().default(""),
  consentimento: z.literal("on", { message: "É preciso concordar com o uso das respostas." }),
});

export type EstadoOB = { erro?: string; enviada?: boolean };

export async function enviarPesquisaOnboarding(token: string, _p: EstadoOB, fd: FormData): Promise<EstadoOB> {
  const parsed = Esquema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { erro: i.path[0] === "consentimento" ? i.message : "Responda todas as perguntas de nota antes de enviar." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("responder_pesquisa_onboarding", {
    p_token: token,
    p: { ...parsed.data, consentimento: true },
  });
  if (error) return { erro: "Não foi possível enviar agora. Tente novamente em instantes." };
  if (data === "respondida") return { erro: "Esta pesquisa já foi respondida." };
  if (data === "expirada") return { erro: "Este link expirou." };
  if (data === "indisponivel") return { erro: "Esta pesquisa ainda não está aberta." };
  if (data !== "ok") return { erro: "Link inválido." };
  return { enviada: true };
}
