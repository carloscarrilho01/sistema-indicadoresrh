import { FormAcao } from "@/components/form-acao";
import { CATEGORIAS_ACAO, CANAIS, STATUS_ACAO } from "@/lib/formato";
import { salvarAcao } from "./actions";

export type AcaoDados = {
  id?: string;
  titulo?: string;
  data?: string;
  categoria?: string;
  publico?: string;
  area_id?: string | null;
  grupo_descricao?: string | null;
  publico_alvo?: number | null;
  responsavel?: string | null;
  canal?: string;
  orcamento_previsto?: number | null;
  orcamento_realizado?: number | null;
  status?: string;
  lembrete_dias?: number;
  participantes?: number | null;
  descricao?: string | null;
};

export function AcaoForm({ acao, areas }: { acao: AcaoDados; areas: { id: string; nome: string }[] }) {
  const a = acao;
  return (
    <FormAcao action={salvarAcao.bind(null, a.id ?? null)} botao={a.id ? "Salvar alterações" : "Criar ação"} limparAoSalvar={false}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="rotulo" htmlFor="titulo">Título</label>
          <input id="titulo" name="titulo" required defaultValue={a.titulo} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="data">Data</label>
          <input id="data" name="data" type="date" required defaultValue={a.data} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="categoria">Categoria</label>
          <select id="categoria" name="categoria" required defaultValue={a.categoria ?? ""} className="campo">
            <option value="" disabled>Selecione…</option>
            {Object.entries(CATEGORIAS_ACAO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="canal">Canal</label>
          <select id="canal" name="canal" defaultValue={a.canal ?? "presencial"} className="campo">
            {Object.entries(CANAIS).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={a.status ?? "planejada"} className="campo">
            {Object.entries(STATUS_ACAO).map(([k, r]) => <option key={k} value={k}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="publico">Público</label>
          <select id="publico" name="publico" defaultValue={a.publico ?? "todos"} className="campo">
            <option value="todos">Todos</option>
            <option value="area">Uma área</option>
            <option value="grupo">Grupo específico</option>
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="area_id">Área (se público = área)</label>
          <select id="area_id" name="area_id" defaultValue={a.area_id ?? ""} className="campo">
            <option value="">—</option>
            {areas.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="grupo_descricao">Grupo (se público = grupo)</label>
          <input id="grupo_descricao" name="grupo_descricao" defaultValue={a.grupo_descricao ?? ""} className="campo" placeholder="Ex.: novos colaboradores" />
        </div>
        <div>
          <label className="rotulo" htmlFor="publico_alvo">Público-alvo (nº de pessoas)</label>
          <input id="publico_alvo" name="publico_alvo" type="number" min={0} defaultValue={a.publico_alvo ?? ""} className="campo" placeholder="Vazio = ativos do público" />
        </div>
        <div>
          <label className="rotulo" htmlFor="responsavel">Responsável</label>
          <input id="responsavel" name="responsavel" defaultValue={a.responsavel ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="lembrete_dias">Lembrete (dias antes)</label>
          <input id="lembrete_dias" name="lembrete_dias" type="number" min={0} max={90} defaultValue={a.lembrete_dias ?? 7} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="orcamento_previsto">Orçamento previsto (R$)</label>
          <input id="orcamento_previsto" name="orcamento_previsto" inputMode="decimal" defaultValue={a.orcamento_previsto ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="orcamento_realizado">Orçamento realizado (R$)</label>
          <input id="orcamento_realizado" name="orcamento_realizado" inputMode="decimal" defaultValue={a.orcamento_realizado ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="participantes">Participantes</label>
          <input id="participantes" name="participantes" type="number" min={0} defaultValue={a.participantes ?? ""} className="campo" />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="rotulo" htmlFor="descricao">Descrição</label>
          <textarea id="descricao" name="descricao" rows={3} defaultValue={a.descricao ?? ""} className="campo" />
        </div>
      </div>
    </FormAcao>
  );
}
