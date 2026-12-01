import { FormAcao } from "@/components/form-acao";
import { MOTIVO_VAGA, TIPO_CONTRATO } from "@/lib/formato";
import { salvarVaga } from "./actions";

type Opcao = { id: string; nome: string };
export type VagaDados = {
  id?: string;
  titulo?: string;
  cargo_id?: string | null;
  area_id?: string | null;
  gestor_nome?: string | null;
  motivo?: string;
  tipo_contrato?: string;
  salario_min?: number | null;
  salario_max?: number | null;
  quantidade?: number;
  data_abertura?: string;
  prazo?: string | null;
  custo?: number | null;
  desligamento_id?: string | null;
  observacoes?: string | null;
};

export function VagaForm({
  vaga,
  areas,
  cargos,
  desligamentos,
}: {
  vaga: VagaDados;
  areas: Opcao[];
  cargos: Opcao[];
  desligamentos: Opcao[];
}) {
  const v = vaga;
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <FormAcao
      action={salvarVaga.bind(null, v.id ?? null)}
      botao={v.id ? "Salvar alterações" : "Abrir vaga"}
      limparAoSalvar={false}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="rotulo" htmlFor="titulo">Título da vaga</label>
          <input id="titulo" name="titulo" required defaultValue={v.titulo} className="campo" placeholder="Ex.: Analista Financeiro Pleno" />
        </div>
        <div>
          <label className="rotulo" htmlFor="cargo_id">Cargo</label>
          <select id="cargo_id" name="cargo_id" defaultValue={v.cargo_id ?? ""} className="campo">
            <option value="">—</option>
            {cargos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="area_id">Área</label>
          <select id="area_id" name="area_id" defaultValue={v.area_id ?? ""} className="campo">
            <option value="">—</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="gestor_nome">Gestor</label>
          <input id="gestor_nome" name="gestor_nome" defaultValue={v.gestor_nome ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="motivo">Motivo</label>
          <select id="motivo" name="motivo" required defaultValue={v.motivo ?? ""} className="campo">
            <option value="" disabled>Selecione…</option>
            {Object.entries(MOTIVO_VAGA).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="desligamento_id">Substitui (se substituição)</label>
          <select id="desligamento_id" name="desligamento_id" defaultValue={v.desligamento_id ?? ""} className="campo">
            <option value="">—</option>
            {desligamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="tipo_contrato">Contratação</label>
          <select id="tipo_contrato" name="tipo_contrato" required defaultValue={v.tipo_contrato ?? "clt"} className="campo">
            {Object.entries(TIPO_CONTRATO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="salario_min">Salário de (R$)</label>
          <input id="salario_min" name="salario_min" inputMode="decimal" defaultValue={v.salario_min ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="salario_max">Salário até (R$)</label>
          <input id="salario_max" name="salario_max" inputMode="decimal" defaultValue={v.salario_max ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="quantidade">Nº de posições</label>
          <input id="quantidade" name="quantidade" type="number" min={1} defaultValue={v.quantidade ?? 1} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="data_abertura">Abertura</label>
          <input id="data_abertura" name="data_abertura" type="date" required defaultValue={v.data_abertura ?? hoje} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="prazo">Prazo desejado (SLA)</label>
          <input id="prazo" name="prazo" type="date" defaultValue={v.prazo ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="custo">Custos da vaga (R$, opcional)</label>
          <input id="custo" name="custo" inputMode="decimal" defaultValue={v.custo ?? ""} className="campo" placeholder="Anúncios, consultoria…" />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="rotulo" htmlFor="observacoes">Observações</label>
          <textarea id="observacoes" name="observacoes" rows={3} defaultValue={v.observacoes ?? ""} className="campo" />
        </div>
      </div>
    </FormAcao>
  );
}
