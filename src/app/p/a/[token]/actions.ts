"use server";

import { createClient } from "@/lib/supabase/server";

export type EstadoAcao = { erro?: string; enviada?: boolean };

export async function avaliarAcao(token: string, _p: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const nota = Number(fd.get("nota"));
  if (!Number.isInteger(nota) || nota < 1 || nota > 5) return { erro: "Escolha uma nota de 1 a 5." };
  if (fd.get("consentimento") !== "on") return { erro: "É preciso concordar com o uso da resposta." };
  const comentario = String(fd.get("comentario") ?? "").slice(0, 2000);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("responder_pesquisa_acao", { p_token: token, p_nota: nota, p_comentario: comentario });
  if (error) return { erro: "Não foi possível enviar agora. Tente novamente." };
  if (data === "ok") return { enviada: true };
  if (data === "expirada") return { erro: "O prazo para avaliar terminou." };
  if (data === "indisponivel") return { erro: "A avaliação ainda não abriu." };
  return { erro: "Link inválido." };
}
