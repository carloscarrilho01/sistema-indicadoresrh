"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileDown, ArrowLeft } from "lucide-react";

export function BarraRelatorio({ mes, area }: { mes: string; area: string | null }) {
  const router = useRouter();
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-linha bg-superficie px-4 py-3 print:hidden">
      <Link href="/" className="btn-secundario"><ArrowLeft className="size-4" aria-hidden />Painel</Link>
      <label className="flex items-center gap-2 text-sm">
        Mês
        <input
          type="month"
          defaultValue={mes}
          className="campo w-auto"
          onChange={(e) => e.target.value && router.push(`/relatorio?mes=${e.target.value}${area ? `&area=${area}` : ""}`)}
        />
      </label>
      <button type="button" onClick={() => window.print()} className="btn-primario ml-auto">
        <FileDown className="size-4" aria-hidden />Baixar PDF
      </button>
      <p className="w-full text-xs text-texto-2 sm:w-auto">
        Na janela de impressão, escolha &quot;Salvar como PDF&quot; e ative &quot;Gráficos de plano de fundo&quot;.
      </p>
    </div>
  );
}
