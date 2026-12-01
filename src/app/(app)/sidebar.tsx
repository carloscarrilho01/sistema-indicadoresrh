"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import {
  LayoutDashboard,
  UserMinus,
  Users,
  CalendarRange,
  FolderTree,
  Building2,
  Briefcase,
  Sprout,
  PartyPopper,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { trocarEmpresa } from "./acoes-gerais";
import { sair } from "../login/actions";
import { PAPEIS } from "@/lib/formato";

type Item = { href: string; rotulo: string; Icone: typeof Users; soEdicao?: boolean; soAdmin?: boolean };

const ITENS: Item[] = [
  { href: "/", rotulo: "Painel", Icone: LayoutDashboard },
  { href: "/vagas", rotulo: "R&S — vagas", Icone: Briefcase },
  { href: "/onboarding", rotulo: "Onboarding", Icone: Sprout },
  { href: "/desligamentos", rotulo: "Desligamentos", Icone: UserMinus, soEdicao: true },
  { href: "/colaboradores", rotulo: "Colaboradores", Icone: Users },
  { href: "/headcount", rotulo: "Headcount mensal", Icone: CalendarRange, soEdicao: true },
  { href: "/cadastros", rotulo: "Áreas e cargos", Icone: FolderTree, soEdicao: true },
  { href: "/empresas", rotulo: "Empresas e usuários", Icone: Building2, soEdicao: true },
];

const EM_BREVE = [
  { rotulo: "Endomarketing", Icone: PartyPopper },
];

export function Sidebar(props: {
  nome: string;
  papel: string | null;
  isAdminTalent: boolean;
  podeEditar: boolean;
  empresas: { id: string; nome: string }[];
  empresaId: string | null;
}) {
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const [pendente, startTransition] = useTransition();

  const itens = ITENS.filter((i) => (!i.soEdicao || props.podeEditar) && (!i.soAdmin || props.isAdminTalent));
  const ativo = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <>
      {/* Barra superior no celular */}
      <div className="flex items-center justify-between bg-marinho px-4 py-3 text-white md:hidden">
        <span className="font-semibold">Indicadores de RH</span>
        <button onClick={() => setAberto((v) => !v)} aria-label={aberto ? "Fechar menu" : "Abrir menu"}>
          {aberto ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      <aside
        className={`${aberto ? "flex" : "hidden"} w-full flex-col bg-marinho text-white md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0`}
      >
        <div className="hidden px-5 pt-6 pb-4 md:block">
          <p className="text-lg font-semibold">Indicadores de RH</p>
          <p className="text-xs text-nevoa">talent.rh</p>
        </div>

        {props.empresas.length > 0 && (
          <div className="px-5 pt-4 pb-3 md:pt-0">
            <label htmlFor="empresa" className="mb-1 block text-xs text-nevoa">Empresa</label>
            {props.empresas.length > 1 ? (
              <select
                id="empresa"
                value={props.empresaId ?? ""}
                disabled={pendente}
                onChange={(e) => startTransition(() => trocarEmpresa(e.target.value))}
                className="w-full rounded-md border border-ardosia bg-ardosia/40 px-2 py-1.5 text-sm text-white outline-none focus:ring-2 focus:ring-nevoa"
              >
                {props.empresas.map((e) => (
                  <option key={e.id} value={e.id} className="text-marinho">{e.nome}</option>
                ))}
              </select>
            ) : (
              <p className="text-sm font-medium">{props.empresas[0].nome}</p>
            )}
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Principal">
          <ul className="space-y-0.5">
            {itens.map(({ href, rotulo, Icone }) => (
              <li key={href}>
                <Link
                  href={href}
                  onClick={() => setAberto(false)}
                  aria-current={ativo(href) ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition ${
                    ativo(href) ? "bg-ardosia font-medium text-white" : "text-nevoa hover:bg-ardosia/50 hover:text-white"
                  }`}
                >
                  <Icone aria-hidden className="size-4" />
                  {rotulo}
                </Link>
              </li>
            ))}
          </ul>

          <p className="mt-6 mb-1 px-3 text-xs text-nevoa/70">Próximas fases</p>
          <ul className="space-y-0.5">
            {EM_BREVE.map(({ rotulo, Icone }) => (
              <li key={rotulo} className="flex items-center gap-3 px-3 py-2 text-sm text-nevoa/60">
                <Icone aria-hidden className="size-4" />
                {rotulo}
                <span className="ml-auto rounded bg-ardosia/40 px-1.5 text-[10px] uppercase">em breve</span>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-ardosia/60 px-5 py-4">
          <p className="truncate text-sm font-medium">{props.nome}</p>
          <p className="text-xs text-nevoa">{props.papel ? PAPEIS[props.papel] : "Sem acesso a empresa"}</p>
          <form action={sair}>
            <button className="mt-3 inline-flex items-center gap-2 text-xs text-nevoa hover:text-white">
              <LogOut aria-hidden className="size-3.5" /> Sair
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
