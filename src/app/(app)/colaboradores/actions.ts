"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { paraISO } from "@/lib/formato";
import type { Resultado } from "@/components/form-acao";

function lerColaborador(fd: FormData) {
  return {
    nome: String(fd.get("nome") ?? "").trim(),
    email: String(fd.get("email") ?? "").trim() || null,
    cargo_id: String(fd.get("cargo_id") ?? "") || null,
    area_id: String(fd.get("area_id") ?? "") || null,
    gestor_nome: String(fd.get("gestor_nome") ?? "").trim() || null,
    data_admissao: paraISO(String(fd.get("data_admissao") ?? "")),
    data_nascimento: paraISO(String(fd.get("data_nascimento") ?? "")),
  };
}

export async function salvarColaborador(id: string | null, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const dados = lerColaborador(fd);
  if (!dados.nome) return { erro: "Informe o nome." };
  if (!dados.data_admissao) return { erro: "Informe a data de admissão." };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("colaboradores").update(dados).eq("id", id).eq("empresa_id", ctx.empresa.id)
    : await supabase.from("colaboradores").insert({ ...dados, empresa_id: ctx.empresa.id });
  if (error) return { erro: error.message };

  revalidatePath("/colaboradores");
  if (id) return { ok: "Dados atualizados." };
  redirect("/colaboradores");
}

export type LinhaImport = Record<string, string>;

/** Importa linhas já lidas do CSV. Cria áreas e cargos que ainda não existem. */
export async function importarColaboradores(linhas: LinhaImport[]): Promise<Resultado & { erros?: string[] }> {
  const ctx = await exigirEdicao();
  if (!linhas.length) return { erro: "A planilha está vazia." };
  if (linhas.length > 2000) return { erro: "Máximo de 2.000 linhas por importação." };

  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const get = (l: LinhaImport, ...nomes: string[]) => {
    for (const k of Object.keys(l)) if (nomes.includes(norm(k).replace(/\s+/g, "_"))) return (l[k] ?? "").trim();
    return "";
  };

  const supabase = await createClient();
  const eid = ctx.empresa.id;

  const [{ data: areas }, { data: cargos }] = await Promise.all([
    supabase.from("areas").select("id, nome").eq("empresa_id", eid),
    supabase.from("cargos").select("id, nome").eq("empresa_id", eid),
  ]);
  const mapaArea = new Map((areas ?? []).map((a) => [norm(a.nome), a.id as string]));
  const mapaCargo = new Map((cargos ?? []).map((c) => [norm(c.nome), c.id as string]));

  const erros: string[] = [];
  const validas: { l: LinhaImport; linha: number }[] = [];
  linhas.forEach((l, i) => {
    const n = i + 2; // linha 1 = cabeçalho
    if (!get(l, "nome")) return erros.push(`Linha ${n}: nome vazio`);
    if (!paraISO(get(l, "data_admissao", "admissao"))) return erros.push(`Linha ${n}: data de admissão inválida (use dd/mm/aaaa)`);
    validas.push({ l, linha: n });
  });

  // Cria áreas/cargos novos
  const novasAreas = [...new Set(validas.map(({ l }) => get(l, "area")).filter((a) => a && !mapaArea.has(norm(a))))];
  const novosCargos = [...new Set(validas.map(({ l }) => get(l, "cargo")).filter((c) => c && !mapaCargo.has(norm(c))))];
  if (novasAreas.length) {
    const { data } = await supabase.from("areas").insert(novasAreas.map((nome) => ({ empresa_id: eid, nome }))).select("id, nome");
    data?.forEach((a) => mapaArea.set(norm(a.nome), a.id));
  }
  if (novosCargos.length) {
    const { data } = await supabase.from("cargos").insert(novosCargos.map((nome) => ({ empresa_id: eid, nome }))).select("id, nome");
    data?.forEach((c) => mapaCargo.set(norm(c.nome), c.id));
  }

  const registros = validas.map(({ l }) => {
    const desl = paraISO(get(l, "data_desligamento", "desligamento"));
    return {
      empresa_id: eid,
      nome: get(l, "nome"),
      email: get(l, "email", "e-mail") || null,
      area_id: mapaArea.get(norm(get(l, "area"))) ?? null,
      cargo_id: mapaCargo.get(norm(get(l, "cargo"))) ?? null,
      gestor_nome: get(l, "gestor") || null,
      data_admissao: paraISO(get(l, "data_admissao", "admissao")),
      data_nascimento: paraISO(get(l, "data_nascimento", "nascimento")),
      data_desligamento: desl,
      status: desl ? "desligado" : "ativo",
    };
  });

  if (registros.length) {
    const { error } = await supabase.from("colaboradores").insert(registros);
    if (error) return { erro: `Erro ao gravar: ${error.message}`, erros };
  }

  revalidatePath("/colaboradores");
  return {
    ok: `${registros.length} colaborador(es) importado(s).${novasAreas.length ? ` ${novasAreas.length} área(s) criada(s).` : ""}${novosCargos.length ? ` ${novosCargos.length} cargo(s) criado(s).` : ""}`,
    erros,
  };
}
