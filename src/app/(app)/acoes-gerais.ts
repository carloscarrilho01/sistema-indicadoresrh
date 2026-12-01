"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { COOKIE_EMPRESA } from "@/lib/contexto";

export async function trocarEmpresa(empresaId: string) {
  const store = await cookies();
  store.set(COOKIE_EMPRESA, empresaId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
}
