"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import Papa from "papaparse";
import { Aviso } from "@/components/ui";
import { importarColaboradores, type LinhaImport } from "../actions";

export function Importador() {
  const [linhas, setLinhas] = useState<LinhaImport[]>([]);
  const [arquivo, setArquivo] = useState("");
  const [resultado, setResultado] = useState<{ erro?: string; ok?: string; erros?: string[] } | null>(null);
  const [pendente, start] = useTransition();

  async function ler(file: File) {
    setResultado(null);
    setArquivo(file.name);
    // CSV do Excel em português costuma vir em Windows-1252: tenta UTF-8 e cai para 1252
    const bytes = await file.arrayBuffer();
    let texto: string;
    try {
      texto = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      texto = new TextDecoder("windows-1252").decode(bytes);
    }
    const r = Papa.parse<LinhaImport>(texto.replace(/^﻿/, ""), {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim(),
    });
    if (r.errors.length && !r.data.length) setResultado({ erro: r.errors[0].message });
    setLinhas(r.data);
  }

  const colunas = linhas[0] ? Object.keys(linhas[0]) : [];

  return (
    <div className="cartao p-5">
      <label className="rotulo" htmlFor="arquivo">Arquivo CSV</label>
      <input
        id="arquivo"
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => e.target.files?.[0] && ler(e.target.files[0])}
        className="block text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ardosia file:px-3 file:py-2 file:text-white"
      />

      {linhas.length > 0 && (
        <>
          <p className="mt-4 text-sm text-texto-2">
            <b className="text-marinho">{arquivo}</b>: {linhas.length} linha(s). Prévia das 5 primeiras:
          </p>
          <div className="mt-2 overflow-x-auto rounded-md border border-linha">
            <table className="tabela">
              <thead><tr>{colunas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {linhas.slice(0, 5).map((l, i) => (
                  <tr key={i}>{colunas.map((c) => <td key={c}>{l[c]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="btn-primario mt-4"
            disabled={pendente}
            onClick={() => start(async () => setResultado(await importarColaboradores(linhas)))}
          >
            {pendente ? "Importando…" : `Importar ${linhas.length} colaborador(es)`}
          </button>
        </>
      )}

      {resultado?.erro && <div className="mt-4"><Aviso tipo="erro">{resultado.erro}</Aviso></div>}
      {resultado?.ok && (
        <div className="mt-4">
          <Aviso tipo="ok">
            {resultado.ok} <Link href="/colaboradores" className="underline">Ver colaboradores</Link>
          </Aviso>
        </div>
      )}
      {!!resultado?.erros?.length && (
        <div className="mt-3">
          <Aviso tipo="erro">
            <p className="font-medium">{resultado.erros.length} linha(s) ignorada(s):</p>
            <ul className="mt-1 list-inside list-disc">
              {resultado.erros.slice(0, 20).map((e) => <li key={e}>{e}</li>)}
            </ul>
          </Aviso>
        </div>
      )}
    </div>
  );
}
