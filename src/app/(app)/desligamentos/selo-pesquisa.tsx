import { SeloStatus } from "@/components/ui";

export type Situacao = "respondida" | "lembrar" | "aguardando" | "expirada" | "sem_link";

export function situacaoPesquisa(
  c: { expira_em: string; respondido_em: string | null; enviado_em: string; lembrete_enviado_em: string | null } | null,
  agora = Date.now(),
): Situacao {
  if (!c) return "sem_link";
  if (c.respondido_em) return "respondida";
  if (Date.parse(c.expira_em) < agora) return "expirada";
  // RF-DS02: lembrete após 3 dias sem resposta
  if (!c.lembrete_enviado_em && agora - Date.parse(c.enviado_em) > 3 * 86_400_000) return "lembrar";
  return "aguardando";
}

export function SeloPesquisa({ situacao }: { situacao: Situacao }) {
  switch (situacao) {
    case "respondida":
      return <SeloStatus status="ok" texto="Respondida" />;
    case "lembrar":
      return <SeloStatus status="atencao" texto="Enviar lembrete" />;
    case "aguardando":
      return <SeloStatus status="neutro" texto="Aguardando resposta" />;
    case "expirada":
      return <SeloStatus status="critico" texto="Link expirado" />;
    default:
      return <SeloStatus status="neutro" texto="Sem link" />;
  }
}
