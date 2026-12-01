import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho } from "@/components/ui";
import { FormAcao } from "@/components/form-acao";
import { TIPOS_DESLIGAMENTO } from "@/lib/formato";
import { criarDesligamento } from "../actions";

export const metadata: Metadata = { title: "Registrar desligamento" };

export default async function NovoDesligamentoPage({ searchParams }: PageProps<"/desligamentos/novo">) {
  const ctx = await exigirEdicao();
  const sp = await searchParams;
  const pre = typeof sp.colaborador === "string" ? sp.colaborador : "";

  const supabase = await createClient();
  const [{ data: ativos }, { data: emp }] = await Promise.all([
    supabase
      .from("colaboradores")
      .select("id, nome, areas(nome)")
      .eq("empresa_id", ctx.empresa.id)
      .eq("status", "ativo")
      .order("nome"),
    supabase.from("empresas").select("pesquisa_anonima_padrao, validade_pesquisa_dias").eq("id", ctx.empresa.id).single(),
  ]);
  const hoje = new Date().toISOString().slice(0, 10);

  return (
    <>
      <Cabecalho
        titulo="Registrar desligamento"
        descricao="Ao salvar, o colaborador passa para desligado e um link único da pesquisa é gerado."
      />
      <FormAcao action={criarDesligamento} botao="Registrar e gerar link" limparAoSalvar={false} className="cartao max-w-2xl p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="rotulo" htmlFor="colaborador_id">Colaborador</label>
            <select id="colaborador_id" name="colaborador_id" required defaultValue={pre} className="campo">
              <option value="" disabled>Selecione…</option>
              {(ativos ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}{(c.areas as unknown as { nome: string } | null)?.nome ? ` — ${(c.areas as unknown as { nome: string }).nome}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="rotulo" htmlFor="tipo">Tipo</label>
            <select id="tipo" name="tipo" required defaultValue="" className="campo">
              <option value="" disabled>Selecione…</option>
              {Object.entries(TIPOS_DESLIGAMENTO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="rotulo" htmlFor="data_desligamento">Data de saída</label>
            <input id="data_desligamento" name="data_desligamento" type="date" required defaultValue={hoje} className="campo" />
          </div>
          <div className="sm:col-span-2">
            <label className="rotulo" htmlFor="motivo_rh">Motivo informado pelo RH</label>
            <textarea id="motivo_rh" name="motivo_rh" rows={3} className="campo" placeholder="Contexto da saída, na visão do RH/gestor" />
          </div>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="anonima" defaultChecked={emp?.pesquisa_anonima_padrao ?? true} className="mt-0.5 size-4 accent-ardosia" />
            <span>
              <b>Pesquisa anônima</b> — as respostas não ficam ligadas ao nome; o sistema guarda só a área e a faixa de tempo de casa.
              O link vale {emp?.validade_pesquisa_dias ?? 15} dias.
            </span>
          </label>
        </div>
      </FormAcao>
    </>
  );
}
