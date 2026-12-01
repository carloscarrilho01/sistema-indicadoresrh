import Link from "next/link";
import { CircleCheck, TriangleAlert, OctagonAlert, Minus, ArrowUp, ArrowDown } from "lucide-react";
import type { ReactNode } from "react";

export function Cabecalho({
  titulo,
  descricao,
  acoes,
}: {
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-marinho">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-texto-2">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export type Status = "ok" | "atencao" | "critico" | "neutro";

const STATUS = {
  ok: { Icone: CircleCheck, texto: "Dentro da meta", cls: "bg-ok-bg text-ok" },
  atencao: { Icone: TriangleAlert, texto: "Atenção", cls: "bg-atencao-bg text-atencao" },
  critico: { Icone: OctagonAlert, texto: "Crítico", cls: "bg-critico-bg text-critico" },
  neutro: { Icone: Minus, texto: "Sem meta", cls: "bg-fundo text-texto-2" },
} as const;

/** Status sempre com cor + ícone + texto (nunca só cor). */
export function SeloStatus({ status, texto }: { status: Status; texto?: string }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${s.cls}`}>
      <s.Icone aria-hidden className="size-3.5" />
      {texto ?? s.texto}
    </span>
  );
}

export function CartaoKpi({
  rotulo,
  valor,
  detalhe,
  status,
  statusTexto,
  variacao,
  menorMelhor,
  href,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  status?: Status;
  statusTexto?: string;
  variacao?: number | null; // em pontos ou %, já calculada
  menorMelhor?: boolean;
  href?: string;
}) {
  const conteudo = (
    <div className="cartao h-full p-4 transition hover:border-nevoa">
      <p className="text-xs font-medium tracking-wide text-texto-2 uppercase">{rotulo}</p>
      <p className="mt-2 text-3xl font-semibold text-marinho">{valor}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-texto-2">
        {variacao !== undefined && variacao !== null && Number.isFinite(variacao) && (
          <Variacao v={variacao} menorMelhor={menorMelhor} />
        )}
        {detalhe && <span>{detalhe}</span>}
      </div>
      {status && (
        <div className="mt-3">
          <SeloStatus status={status} texto={statusTexto} />
        </div>
      )}
    </div>
  );
  return href ? <Link href={href} className="block">{conteudo}</Link> : conteudo;
}

function Variacao({ v, menorMelhor }: { v: number; menorMelhor?: boolean }) {
  if (Math.abs(v) < 0.05) return <span>estável vs mês anterior</span>;
  const subiu = v > 0;
  const bom = menorMelhor ? !subiu : subiu;
  const Icone = subiu ? ArrowUp : ArrowDown;
  return (
    <span className={`inline-flex items-center gap-0.5 font-medium ${bom ? "text-ok" : "text-critico"}`}>
      <Icone aria-hidden className="size-3" />
      {subiu ? "+" : ""}
      {v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} p.p. vs mês anterior
    </span>
  );
}

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="cartao flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="font-medium text-marinho">{titulo}</p>
      {children && <div className="mt-2 max-w-md text-sm text-texto-2">{children}</div>}
    </div>
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "info" | "erro" | "ok"; children: ReactNode }) {
  const cls =
    tipo === "erro"
      ? "bg-critico-bg text-critico"
      : tipo === "ok"
        ? "bg-ok-bg text-ok"
        : "bg-fundo text-texto-2 border border-linha";
  const Icone = tipo === "erro" ? OctagonAlert : tipo === "ok" ? CircleCheck : TriangleAlert;
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={`flex items-start gap-2 rounded-md px-3 py-2 text-sm ${cls}`}>
      <Icone aria-hidden className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
