import { getContexto } from "@/lib/contexto";
import { Sidebar } from "./sidebar";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getContexto();

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        nome={ctx.nome}
        papel={ctx.papel}
        isAdminTalent={ctx.isAdminTalent}
        podeEditar={ctx.podeEditar}
        empresas={ctx.empresas.map((e) => ({ id: e.id, nome: e.nome }))}
        empresaId={ctx.empresa?.id ?? null}
      />
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
