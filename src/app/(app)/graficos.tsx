"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  LabelList,
} from "recharts";

// Série única em azul-aço (paleta do PRD); grade e eixos recessivos
const SERIE = "#5b7489";
const GRADE = "#e3e8ee";
const EIXO = "#4a5868";
const META = "#9c4430";

const fmtPct = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

function Dica({ active, payload, label, formato }: { active?: boolean; payload?: { value: number; payload: Record<string, unknown> }[]; label?: string; formato: (v: number, p: Record<string, unknown>) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-md border border-linha bg-superficie px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-marinho">{label}</p>
      <p className="text-texto-2">{formato(payload[0].value, payload[0].payload)}</p>
    </div>
  );
}

export function GraficoTurnover({
  dados,
  meta,
}: {
  dados: { mes: string; turnover: number | null; admissoes: number; desligamentos: number; headcount: number }[];
  meta: number | null;
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={dados} margin={{ top: 16, right: 8, bottom: 0, left: -12 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke={GRADE} />
          <XAxis dataKey="mes" tick={{ fontSize: 11, fill: EIXO }} tickLine={false} axisLine={{ stroke: GRADE }} />
          <YAxis tick={{ fontSize: 11, fill: EIXO }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
          <Tooltip
            cursor={{ fill: "rgba(143,161,178,0.15)" }}
            content={
              <Dica
                formato={(v, p) =>
                  `Turnover ${v === null ? "—" : fmtPct(v)} · ${p.admissoes} admissões, ${p.desligamentos} desligamentos · headcount ${Number(p.headcount).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}`
                }
              />
            }
          />
          {meta !== null && (
            <ReferenceLine
              y={meta}
              stroke={META}
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{ value: `Meta ${fmtPct(meta)}`, position: "insideTopRight", fill: META, fontSize: 11 }}
            />
          )}
          <Bar dataKey="turnover" fill={SERIE} radius={[4, 4, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barras horizontais de série única, ordenadas, com rótulo de valor na ponta. */
export function GraficoBarrasH({
  dados,
  maximo,
  sufixo = "",
  casas = 0,
}: {
  dados: { rotulo: string; valor: number }[];
  maximo?: number;
  sufixo?: string;
  casas?: number;
}) {
  const fmt = (v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas })}${sufixo}`;
  return (
    <div className="w-full" style={{ height: Math.max(120, dados.length * 36 + 16) }}>
      <ResponsiveContainer>
        <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }} barCategoryGap="22%">
          <XAxis type="number" hide domain={[0, maximo ?? "dataMax"]} />
          <YAxis type="category" dataKey="rotulo" width={150} tick={{ fontSize: 12, fill: EIXO }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "rgba(143,161,178,0.15)" }} content={<Dica formato={(v) => fmt(v)} />} />
          <Bar dataKey="valor" fill={SERIE} radius={[0, 4, 4, 0]} maxBarSize={22}>
            <LabelList dataKey="valor" position="right" formatter={(v: unknown) => fmt(Number(v))} style={{ fontSize: 12, fill: "#0e1626" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
