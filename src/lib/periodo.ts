// Filtro de período (meses "aaaa-mm") compartilhado pelas telas de indicadores
import { listaMeses, ultimoDia } from "@/lib/indicadores/turnover";

export function mesHoje() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function mesesAntes(aaaamm: string, n: number) {
  const [a, m] = aaaamm.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Lê ?de=aaaa-mm&ate=aaaa-mm; padrão: últimos 12 meses. */
export function lerPeriodo(sp: Record<string, string | string[] | undefined>) {
  const valido = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);
  const ate = valido(sp.ate) ? sp.ate : mesHoje();
  let de = valido(sp.de) ? sp.de : mesesAntes(ate, 11);
  if (de > ate) de = mesesAntes(ate, 11);
  const meses = listaMeses(`${de}-01`, `${ate}-01`);
  return { de, ate, meses, inicio: meses[0], fim: ultimoDia(meses[meses.length - 1]) };
}
