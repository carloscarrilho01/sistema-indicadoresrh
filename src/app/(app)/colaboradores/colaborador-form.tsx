import { FormAcao } from "@/components/form-acao";
import { salvarColaborador } from "./actions";

type Opcao = { id: string; nome: string };
export type ColaboradorDados = {
  id: string;
  nome: string;
  email: string | null;
  cargo_id: string | null;
  area_id: string | null;
  gestor_nome: string | null;
  data_admissao: string;
  data_nascimento: string | null;
};

export function ColaboradorForm({
  colaborador,
  areas,
  cargos,
}: {
  colaborador?: ColaboradorDados;
  areas: Opcao[];
  cargos: Opcao[];
}) {
  const c = colaborador;
  return (
    <FormAcao
      action={salvarColaborador.bind(null, c?.id ?? null)}
      botao={c ? "Salvar alterações" : "Cadastrar colaborador"}
      limparAoSalvar={false}
      className="cartao p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="rotulo" htmlFor="nome">Nome completo</label>
          <input id="nome" name="nome" required defaultValue={c?.nome} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="email">E-mail (para envio de pesquisas)</label>
          <input id="email" name="email" type="email" defaultValue={c?.email ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="gestor_nome">Gestor direto</label>
          <input id="gestor_nome" name="gestor_nome" defaultValue={c?.gestor_nome ?? ""} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="area_id">Área</label>
          <select id="area_id" name="area_id" defaultValue={c?.area_id ?? ""} className="campo">
            <option value="">—</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="cargo_id">Cargo</label>
          <select id="cargo_id" name="cargo_id" defaultValue={c?.cargo_id ?? ""} className="campo">
            <option value="">—</option>
            {cargos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="data_admissao">Data de admissão</label>
          <input id="data_admissao" name="data_admissao" type="date" required defaultValue={c?.data_admissao} className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="data_nascimento">Data de nascimento</label>
          <input id="data_nascimento" name="data_nascimento" type="date" defaultValue={c?.data_nascimento ?? ""} className="campo" />
        </div>
      </div>
    </FormAcao>
  );
}
