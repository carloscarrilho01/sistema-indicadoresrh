// Formatação pt-BR e rótulos usados em todo o sistema

export function dataBR(iso: string | null | undefined) {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** Aceita dd/mm/aaaa ou aaaa-mm-dd; devolve aaaa-mm-dd ou null. */
export function paraISO(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const v = valor.trim();
  let m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

export function pct(v: number | null | undefined, casas = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}

export function num(v: number | null | undefined, casas = 1) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return v.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: casas });
}

export function reais(v: number | null | undefined) {
  if (v === null || v === undefined) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** "2026-03-01" → "mar/26" */
export function mesCurto(iso: string) {
  const [a, m] = iso.split("-");
  return `${MESES[Number(m) - 1]}/${a.slice(2)}`;
}

export const TIPOS_DESLIGAMENTO: Record<string, string> = {
  pedido_demissao: "Pedido de demissão",
  sem_justa_causa: "Dispensa sem justa causa",
  justa_causa: "Justa causa",
  fim_contrato: "Fim de contrato",
  acordo: "Acordo",
};

export const MOTIVOS_SAIDA: Record<string, string> = {
  salario_beneficios: "Salário e benefícios",
  lideranca: "Liderança",
  crescimento: "Crescimento",
  clima: "Clima",
  carga_trabalho: "Carga de trabalho",
  proposta_externa: "Proposta externa",
  mudanca_pessoal: "Mudança pessoal",
  outro: "Outro",
};

export const DIMENSOES: Record<string, string> = {
  lideranca: "Liderança direta",
  remuneracao: "Remuneração",
  desenvolvimento: "Desenvolvimento",
  ambiente: "Ambiente",
  comunicacao: "Comunicação",
  onboarding: "Onboarding recebido",
};

export const STATUS_VAGA: Record<string, string> = {
  aberta: "Aberta",
  em_andamento: "Em andamento",
  pausada: "Pausada",
  fechada: "Fechada",
  cancelada: "Cancelada",
};

export const MOTIVO_VAGA: Record<string, string> = {
  aumento_quadro: "Aumento de quadro",
  substituicao: "Substituição",
};

export const TIPO_CONTRATO: Record<string, string> = {
  clt: "CLT",
  pj: "PJ",
  estagio: "Estágio",
  temporario: "Temporário",
};

export const ORIGENS: Record<string, string> = {
  indicacao: "Indicação",
  linkedin: "LinkedIn",
  site: "Site",
  banco_talentos: "Banco de talentos",
  parceiro: "Parceiro",
  outro: "Outro",
};

export const FASES_ONBOARDING: Record<string, string> = {
  pre_admissao: "Pré-admissão",
  dia_1: "Dia 1",
  semana_1: "Semana 1",
  d30: "30 dias",
  d60: "60 dias",
  d90: "90 dias",
};

export const RESPONSAVEIS: Record<string, string> = {
  rh: "RH",
  gestor: "Gestor",
  ti: "TI",
  socios: "Sócios",
  colaborador: "Colaborador",
};

export const DIMENSOES_ONBOARDING: Record<string, string> = {
  clareza: "Clareza do papel",
  apoio_gestor: "Apoio do gestor",
  acolhimento: "Acolhimento do time",
  ferramentas: "Ferramentas e acessos prontos",
  pertencimento: "Sente-se parte da equipe",
};

export const CATEGORIAS_ACAO: Record<string, string> = {
  datas_comemorativas: "Datas comemorativas",
  saude_bem_estar: "Saúde e bem-estar",
  reconhecimento: "Reconhecimento",
  integracao_cultura: "Integração e cultura",
  comunicacao_interna: "Comunicação interna",
  desenvolvimento: "Desenvolvimento",
  diversidade_inclusao: "Diversidade e inclusão",
};

export const STATUS_ACAO: Record<string, string> = {
  planejada: "Planejada",
  em_preparacao: "Em preparação",
  realizada: "Realizada",
  cancelada: "Cancelada",
};

export const CANAIS: Record<string, string> = {
  presencial: "Presencial",
  email: "E-mail",
  whatsapp: "WhatsApp",
  mural: "Mural",
  online: "Online",
};

export const MESES_LONGOS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

export const PAPEIS: Record<string, string> = {
  admin: "Admin talent.rh",
  rh: "RH",
  gestor: "Gestor",
  socio: "Sócio / diretoria",
};
