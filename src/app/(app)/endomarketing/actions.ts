"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { paraISO, CATEGORIAS_ACAO, STATUS_ACAO, CANAIS } from "@/lib/formato";
import type { Resultado } from "@/components/form-acao";

function valor(fd: FormData, k: string) {
  let s = String(fd.get(k) ?? "").replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
function inteiro(fd: FormData, k: string) {
  const s = String(fd.get(k) ?? "").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

function revalidar(id?: string) {
  revalidatePath("/endomarketing");
  if (id) revalidatePath(`/endomarketing/${id}`);
  revalidatePath("/");
}

export async function salvarAcao(id: string | null, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const dados = {
    titulo: String(fd.get("titulo") ?? "").trim(),
    data: paraISO(String(fd.get("data") ?? "")),
    categoria: String(fd.get("categoria") ?? ""),
    publico: String(fd.get("publico") ?? "todos"),
    area_id: String(fd.get("area_id") ?? "") || null,
    grupo_descricao: String(fd.get("grupo_descricao") ?? "").trim() || null,
    publico_alvo: inteiro(fd, "publico_alvo"),
    responsavel: String(fd.get("responsavel") ?? "").trim() || null,
    canal: String(fd.get("canal") ?? "presencial"),
    orcamento_previsto: valor(fd, "orcamento_previsto"),
    orcamento_realizado: valor(fd, "orcamento_realizado"),
    lembrete_dias: inteiro(fd, "lembrete_dias") ?? 7,
    participantes: inteiro(fd, "participantes"),
    descricao: String(fd.get("descricao") ?? "").trim() || null,
    status: String(fd.get("status") ?? "planejada"),
  };
  if (!dados.titulo) return { erro: "Informe o título da ação." };
  if (!dados.data) return { erro: "Informe a data." };
  if (!(dados.categoria in CATEGORIAS_ACAO)) return { erro: "Escolha a categoria." };
  if (!(dados.canal in CANAIS) || !(dados.status in STATUS_ACAO)) return { erro: "Canal ou status inválido." };
  if (!["todos", "area", "grupo"].includes(dados.publico)) return { erro: "Público inválido." };
  if (dados.publico === "area" && !dados.area_id) return { erro: "Escolha a área do público." };
  if ([dados.orcamento_previsto, dados.orcamento_realizado, dados.publico_alvo, dados.participantes, dados.lembrete_dias].some((x) => Number.isNaN(x)))
    return { erro: "Verifique os números e valores em R$." };
  if (dados.publico !== "area") dados.area_id = null;

  const supabase = await createClient();

  // Público-alvo automático quando vazio: ativos da empresa ou da área
  if (dados.publico_alvo === null && dados.publico !== "grupo") {
    let q = supabase.from("colaboradores").select("id", { count: "exact", head: true }).eq("empresa_id", ctx.empresa.id).eq("status", "ativo");
    if (dados.area_id) q = q.eq("area_id", dados.area_id);
    const { count } = await q;
    dados.publico_alvo = count ?? null;
  }

  if (id) {
    const { error } = await supabase.from("acoes_endomarketing").update(dados).eq("id", id).eq("empresa_id", ctx.empresa.id);
    if (error) return { erro: error.message };
    revalidar(id);
    return { ok: "Ação salva." };
  }
  const { data, error } = await supabase
    .from("acoes_endomarketing")
    .insert({ ...dados, empresa_id: ctx.empresa.id })
    .select("id")
    .single();
  if (error) return { erro: error.message };
  revalidar();
  redirect(`/endomarketing/${data.id}`);
}

export async function mudarStatusAcao(id: string, status: string) {
  const ctx = await exigirEdicao();
  if (!(status in STATUS_ACAO)) return;
  const supabase = await createClient();
  await supabase.from("acoes_endomarketing").update({ status }).eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidar(id);
}

/** RF-EM06: após a ação, registra participantes e custo realizado. */
export async function registrarRealizacao(id: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const participantes = inteiro(fd, "participantes");
  const realizado = valor(fd, "orcamento_realizado");
  if (participantes === null || Number.isNaN(participantes)) return { erro: "Informe o número de participantes." };
  if (Number.isNaN(realizado)) return { erro: "Valor realizado inválido." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("acoes_endomarketing")
    .update({ status: "realizada", participantes, orcamento_realizado: realizado })
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id);
  if (error) return { erro: error.message };
  revalidar(id);
  return { ok: "Ação marcada como realizada." };
}

export async function excluirAcao(id: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data: anexos } = await supabase.from("anexos_acao").select("caminho").eq("acao_id", id);
  if (anexos?.length) await supabase.storage.from("endomarketing").remove(anexos.map((a) => a.caminho));
  await supabase.from("acoes_endomarketing").delete().eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidar();
  redirect("/endomarketing");
}

// ---------------------------------------------------------------------
// Anexos (RF-EM07)
// ---------------------------------------------------------------------
const TIPOS_OK = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

export async function enviarAnexos(acaoId: string, _p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const arquivos = fd.getAll("arquivos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!arquivos.length) return { erro: "Escolha ao menos um arquivo." };
  if (arquivos.length > 10) return { erro: "Envie até 10 arquivos por vez." };
  if (arquivos.reduce((s, f) => s + f.size, 0) > 25 * 1024 * 1024) return { erro: "Envie até 25 MB por vez." };

  const supabase = await createClient();
  const erros: string[] = [];
  let enviados = 0;
  for (const f of arquivos) {
    if (!TIPOS_OK.has(f.type)) { erros.push(`${f.name}: tipo não aceito`); continue; }
    if (f.size > 10 * 1024 * 1024) { erros.push(`${f.name}: maior que 10 MB`); continue; }
    const seguro = f.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-80);
    const caminho = `${ctx.empresa.id}/${acaoId}/${crypto.randomUUID()}-${seguro}`;
    const { error } = await supabase.storage.from("endomarketing").upload(caminho, f, { contentType: f.type });
    if (error) { erros.push(`${f.name}: ${error.message}`); continue; }
    await supabase.from("anexos_acao").insert({
      empresa_id: ctx.empresa.id, acao_id: acaoId, caminho, nome: f.name, tipo: f.type, tamanho: f.size,
    });
    enviados++;
  }
  revalidar(acaoId);
  if (erros.length) return { erro: `${enviados} enviado(s). Problemas: ${erros.join("; ")}` };
  return { ok: `${enviados} arquivo(s) enviado(s).` };
}

export async function excluirAnexo(anexoId: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  const { data } = await supabase.from("anexos_acao").select("caminho, acao_id").eq("id", anexoId).eq("empresa_id", ctx.empresa.id).single();
  if (!data) return;
  await supabase.storage.from("endomarketing").remove([data.caminho]);
  await supabase.from("anexos_acao").delete().eq("id", anexoId);
  revalidar(data.acao_id);
}

// ---------------------------------------------------------------------
// Datas próprias da empresa (RF-EM03)
// ---------------------------------------------------------------------
export async function criarDataPropria(_p: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigirEdicao();
  const nome = String(fd.get("nome") ?? "").trim();
  const mes = Number(fd.get("mes"));
  const diaTxt = String(fd.get("dia") ?? "").trim();
  const dia = diaTxt ? Number(diaTxt) : null;
  const categoria = String(fd.get("categoria") ?? "datas_comemorativas");
  if (!nome) return { erro: "Informe o nome." };
  if (!(mes >= 1 && mes <= 12)) return { erro: "Mês inválido." };
  if (dia !== null && !(dia >= 1 && dia <= 31)) return { erro: "Dia inválido." };
  if (!(categoria in CATEGORIAS_ACAO)) return { erro: "Categoria inválida." };
  const supabase = await createClient();
  const { error } = await supabase.from("datas_comemorativas").insert({ empresa_id: ctx.empresa.id, nome, mes, dia, categoria });
  if (error) return { erro: error.message };
  revalidatePath("/endomarketing");
  return { ok: `"${nome}" incluída no calendário da empresa.` };
}

export async function excluirDataPropria(id: string) {
  const ctx = await exigirEdicao();
  const supabase = await createClient();
  await supabase.from("datas_comemorativas").delete().eq("id", id).eq("empresa_id", ctx.empresa.id);
  revalidatePath("/endomarketing");
}
