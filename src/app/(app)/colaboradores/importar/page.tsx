import type { Metadata } from "next";
import { exigirEdicao } from "@/lib/contexto";
import { Cabecalho } from "@/components/ui";
import { Importador } from "./importador";

export const metadata: Metadata = { title: "Importar colaboradores" };

export default async function ImportarPage() {
  await exigirEdicao();
  return (
    <>
      <Cabecalho
        titulo="Importar colaboradores"
        descricao="Envie um CSV (exportado do Excel ou Google Planilhas). Áreas e cargos que não existem são criados automaticamente."
      />
      <div className="cartao mb-6 p-5 text-sm">
        <p className="mb-2 font-medium text-marinho">Colunas aceitas (a primeira linha deve ser o cabeçalho):</p>
        <ul className="list-inside list-disc space-y-1 text-texto-2">
          <li><b>nome</b> e <b>data_admissao</b> — obrigatórias</li>
          <li>email, area, cargo, gestor, data_nascimento, data_desligamento — opcionais</li>
          <li>Datas em dd/mm/aaaa. Separador vírgula ou ponto e vírgula.</li>
        </ul>
        <a href="/modelo-colaboradores.csv" download className="mt-3 inline-block font-medium text-ardosia underline">
          Baixar planilha modelo
        </a>
      </div>
      <Importador />
    </>
  );
}
