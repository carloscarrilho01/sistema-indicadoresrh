// Cálculo dos indicadores de rotatividade (PRD — Módulo Pesquisa de desligamento)
// Funções puras: recebem os registros e devolvem os números.

export type ColabTO = {
  id: string;
  area_id: string | null;
  data_admissao: string; // aaaa-mm-dd
  data_desligamento: string | null;
};

export type DeslTO = {
  colaborador_id: string;
  tipo: string;
  data_desligamento: string;
};

export type HeadcountTO = { area_id: string | null; mes: string; quantidade: number };

export type MesTO = {
  mes: string; // aaaa-mm-01
  admissoes: number;
  desligamentos: number;
  voluntarios: number;
  headcount: number;
  headcountInformado: boolean;
  turnover: number | null;
  turnoverVoluntario: number | null;
};

export type ResumoTO = {
  meses: MesTO[];
  turnoverMedio: number | null;
  turnoverVoluntarioMedio: number | null;
  turnoverPrecoce: number | null;
  saidasPrecoces: number;
  admissoes: number;
  desligamentos: number;
  tempoMedioCasaMeses: number | null;
  porTipo: Record<string, number>;
  headcountAtual: number;
};

/** Lista "aaaa-mm-01" de inicio até fim (inclusive). */
export function listaMeses(inicio: string, fim: string): string[] {
  const out: string[] = [];
  let [a, m] = inicio.split("-").map(Number);
  const [af, mf] = fim.split("-").map(Number);
  while (a < af || (a === af && m <= mf)) {
    out.push(`${a}-${String(m).padStart(2, "0")}-01`);
    m++;
    if (m > 12) {
      m = 1;
      a++;
    }
  }
  return out;
}

export function ultimoDia(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes.slice(0, 7)}-${String(d).padStart(2, "0")}`;
}

function ativoEm(c: ColabTO, dia: string) {
  return c.data_admissao <= dia && (!c.data_desligamento || c.data_desligamento > dia);
}

export function diasEntre(inicio: string, fim: string) {
  return Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000);
}

const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

export function calcularTurnover(
  colabs: ColabTO[],
  desls: DeslTO[],
  headcounts: HeadcountTO[],
  meses: string[],
  areaId: string | null,
  hoje: string,
): ResumoTO {
  const cs = areaId ? colabs.filter((c) => c.area_id === areaId) : colabs;
  const porId = new Map(cs.map((c) => [c.id, c]));
  const ds = desls.filter((d) => porId.has(d.colaborador_id));

  const linhas: MesTO[] = meses.map((mes) => {
    const fimMes = ultimoDia(mes);
    const doMes = (iso: string) => iso >= mes && iso <= fimMes;

    const admissoes = cs.filter((c) => doMes(c.data_admissao)).length;
    const deslMes = ds.filter((d) => doMes(d.data_desligamento));
    const voluntarios = deslMes.filter((d) => d.tipo === "pedido_demissao").length;

    // Headcount: informado pelo RH tem prioridade; senão, média início/fim do mês pelo cadastro
    let informado: number | null = null;
    if (areaId) {
      informado = headcounts.find((h) => h.mes === mes && h.area_id === areaId)?.quantidade ?? null;
    } else {
      const total = headcounts.find((h) => h.mes === mes && h.area_id === null);
      const porArea = headcounts.filter((h) => h.mes === mes && h.area_id !== null);
      informado = total?.quantidade ?? (porArea.length ? porArea.reduce((s, h) => s + h.quantidade, 0) : null);
    }
    const diaAntes = new Date(Date.parse(mes) - 86_400_000).toISOString().slice(0, 10);
    const calculado =
      (cs.filter((c) => ativoEm(c, diaAntes)).length + cs.filter((c) => ativoEm(c, fimMes)).length) / 2;
    const headcount = informado ?? calculado;

    return {
      mes,
      admissoes,
      desligamentos: deslMes.length,
      voluntarios,
      headcount,
      headcountInformado: informado !== null,
      turnover: headcount > 0 ? (((admissoes + deslMes.length) / 2) / headcount) * 100 : null,
      turnoverVoluntario: headcount > 0 ? (voluntarios / headcount) * 100 : null,
    };
  });

  const inicio = meses[0];
  const fim = ultimoDia(meses[meses.length - 1]);
  const noPeriodo = (iso: string) => iso >= inicio && iso <= fim;

  const deslPeriodo = ds.filter((d) => noPeriodo(d.data_desligamento));
  const admPeriodo = cs.filter((c) => noPeriodo(c.data_admissao));

  const tempos = deslPeriodo
    .map((d) => {
      const c = porId.get(d.colaborador_id)!;
      return diasEntre(c.data_admissao, d.data_desligamento);
    })
    .filter((x) => x >= 0);
  const precoces = tempos.filter((t) => t < 90).length;

  const porTipo: Record<string, number> = {};
  deslPeriodo.forEach((d) => (porTipo[d.tipo] = (porTipo[d.tipo] ?? 0) + 1));

  return {
    meses: linhas,
    turnoverMedio: media(linhas.flatMap((l) => (l.turnover === null ? [] : [l.turnover]))),
    turnoverVoluntarioMedio: media(
      linhas.flatMap((l) => (l.turnoverVoluntario === null ? [] : [l.turnoverVoluntario])),
    ),
    turnoverPrecoce: admPeriodo.length ? (precoces / admPeriodo.length) * 100 : null,
    saidasPrecoces: precoces,
    admissoes: admPeriodo.length,
    desligamentos: deslPeriodo.length,
    tempoMedioCasaMeses: tempos.length ? (media(tempos)! / 30.44) : null,
    porTipo,
    headcountAtual: cs.filter((c) => ativoEm(c, hoje)).length,
  };
}
