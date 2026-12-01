"use client";

import { useState } from "react";
import { Copy, Mail, MessageCircle, Check } from "lucide-react";

export function LinkPesquisa({
  url,
  nome,
  email,
  empresa,
}: {
  url: string;
  nome: string;
  email: string | null;
  empresa: string;
}) {
  const [copiado, setCopiado] = useState<"" | "link" | "msg">("");
  const primeiro = nome.split(" ")[0];
  const mensagem =
    `Olá, ${primeiro}! Obrigado pelo tempo que passou com a gente na ${empresa}. ` +
    `Gostaríamos muito de ouvir sua opinião em uma pesquisa rápida (cerca de 5 minutos): ${url}`;

  async function copiar(texto: string, qual: "link" | "msg") {
    await navigator.clipboard.writeText(texto);
    setCopiado(qual);
    setTimeout(() => setCopiado(""), 2000);
  }

  const mailto = `mailto:${email ?? ""}?subject=${encodeURIComponent(`Pesquisa de desligamento — ${empresa}`)}&body=${encodeURIComponent(mensagem)}`;

  return (
    <div>
      <div className="flex gap-2">
        <input readOnly value={url} className="campo font-mono text-xs" aria-label="Link da pesquisa" onFocus={(e) => e.target.select()} />
        <button type="button" onClick={() => copiar(url, "link")} className="btn-secundario shrink-0">
          {copiado === "link" ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          {copiado === "link" ? "Copiado" : "Copiar"}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a href={mailto} className="btn-secundario"><Mail className="size-4" aria-hidden />Enviar por e-mail</a>
        <button type="button" onClick={() => copiar(mensagem, "msg")} className="btn-secundario">
          <MessageCircle className="size-4" aria-hidden />
          {copiado === "msg" ? "Mensagem copiada" : "Copiar mensagem p/ WhatsApp"}
        </button>
      </div>
    </div>
  );
}
