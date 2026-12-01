import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { createClient } from "@/lib/supabase/server";
import { Cabecalho } from "@/components/ui";
import { FormAcao } from "@/components/form-acao";
import { mesCurto } from "@/lib/formato";
import { ultimoDia } from "@/lib/indicadores/turnover";
import { salvarHeadcount } from "./actions";

export const metadata: Metadata = { title: "Headcount mensal" };

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default async function HeadcountPage({ searchParams }: PageProps<"/headcount">) {
  const ctx = await exigirEdicao();
  const sp = await searchParams;
  const mesParam = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? `${sp.mes}-01` : mesAtual();

  const supabase = await createClient();
  const [{ data: areas }, { data: informados }, { data: colabs }, { data: historico }] = await Promise.all([
    supabase.from("areas").select("id, nome").eq("empresa_id", ctx.empresa.id).order("nome"),
    supabase.from("headcount_mensal").select("area_id, quantidade").eq("empresa_id", ctx.empresa.id).eq("mes", mesParam),
    supabase
      .from("colaboradores")
      .select("area_id, data_admissao, data_desligamento")
      .eq("empresa_id", ctx.empresa.id)
      .lte("data_admissao", ultimoDia(mesParam)),
    supabase
      .from("headcount_mensal")
      .select("mes, quantidade, area_id")
      .eq("empresa_id", ctx.empresa.id)
      .order("mes", { ascending: false })
      .limit(200),
  ]);

  // Sugestão pelo cadastro: ativos no último dia do mês
  const fim = ultimoDia(mesParam);
  const ativos = (colabs ?? []).filter((c) => !c.data_desligamento || c.data_desligamento > fim);
  const sugestao = (areaId: string | null) =>
    areaId ? ativos.filter((c) => c.area_id === areaId).length : ativos.length;
  const valor = (areaId: string | null) => informados?.find((h) => h.area_id === areaId)?.quantidade ?? "";

  const meses = [...new Set((historico ?? []).map((h) => h.mes as string))].slice(0, 12);

  return (
    <>
      <Cabecalho
        titulo="Headcount mensal"
        descricao="Sem integração com a folha no MVP: informe o número de colaboradores por mês. Se deixar em branco, o sistema usa o cadastro de colaboradores."
      />

      <form className="mb-4 flex items-end gap-3">
        <div>
          <label className="rotulo" htmlFor="mes">Mês</label>
          <input id="mes" name="mes" type="month" defaultValue={mesParam.slice(0, 7)} className="campo" />
        </div>
        <button className="btn-secundario">Abrir</button>
      </form>

      <FormAcao action={salvarHeadcount.bind(null, mesParam)} limparAoSalvar={false} className="cartao p-5" key={mesParam}>
        <h2 className="mb-4 font-semibold text-marinho">Headcount de {mesCurto(mesParam)}</h2>
        <table className="tabela max-w-xl">
          <thead><tr><th>Recorte</th><th>Pelo cadastro</th><th>Informado pelo RH</th></tr></thead>
          <tbody>
            <tr>
              <td className="font-medium">Empresa toda</td>
              <td className="text-texto-2">{sugestao(null)}</td>
              <td><input name="hc:total" inputMode="numeric" defaultValue={valor(null)} className="campo w-28" aria-label="Headcount empresa toda" /></td>
            </tr>
            {(areas ?? []).map((a) => (
              <tr key={a.id}>
                <td>{a.nome}</td>
                <td className="text-texto-2">{sugestao(a.id)}</td>
                <td><input name={`hc:${a.id}`} inputMode="numeric" defaultValue={valor(a.id)} className="campo w-28" aria-label={`Headcount ${a.nome}`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </FormAcao>

      {meses.length > 0 && (
        <section className="cartao mt-6 p-5">
          <h2 className="mb-3 font-semibold text-marinho">Meses já informados</h2>
          <div className="flex flex-wrap gap-2">
            {meses.map((m) => {
              const total = historico!.filter((h) => h.mes === m);
              const geral = total.find((h) => h.area_id === null)?.quantidade ?? total.reduce((s, h) => s + h.quantidade, 0);
              return (
                <a key={m} href={`/headcount?mes=${m.slice(0, 7)}`} className="rounded-md border border-linha px-3 py-1.5 text-sm hover:border-nevoa">
                  {mesCurto(m)} · <b>{geral}</b>
                </a>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
