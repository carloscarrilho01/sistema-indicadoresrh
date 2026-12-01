"use client";

import { useState } from "react";
import { Copy, Check, Mail, MessageCircle } from "lucide-react";

/** Link de pesquisa com copiar, e-mail e mensagem pronta para WhatsApp. */
export function CopiarLink({
  url,
  mensagem,
  email,
  assunto,
  compacto = false,
}: {
  url: string;
  mensagem: string;
  email?: string | null;
  assunto: string;
  compacto?: boolean;
}) {
  const [copiado, setCopiado] = useState<"" | "link" | "msg">("");
  async function copiar(texto: string, qual: "link" | "msg") {
    await navigator.clipboard.writeText(texto);
    setCopiado(qual);
    setTimeout(() => setCopiado(""), 2000);
  }
  const mailto = `mailto:${email ?? ""}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(mensagem)}`;
  const cls = compacto ? "btn-secundario px-2.5 py-1 text-xs" : "btn-secundario";

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => copiar(url, "link")} className={cls}>
        {copiado === "link" ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        {copiado === "link" ? "Copiado" : "Copiar link"}
      </button>
      <a href={mailto} className={cls}><Mail className="size-3.5" aria-hidden />E-mail</a>
      <button type="button" onClick={() => copiar(mensagem, "msg")} className={cls}>
        <MessageCircle className="size-3.5" aria-hidden />
        {copiado === "msg" ? "Mensagem copiada" : "WhatsApp"}
      </button>
    </div>
  );
}
