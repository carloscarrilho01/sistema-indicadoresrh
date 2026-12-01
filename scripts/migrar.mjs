// Aplica as migrations de supabase/migrations/ no banco, em ordem, uma única vez cada.
// Uso: npm run db:migrar   (lê SUPABASE_DB_URL do .env.local)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

function lerEnv(arquivo) {
  try {
    for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {}
}
lerEnv(".env.local");

const url = process.env.SUPABASE_DB_URL;
if (!url) {
  console.error("SUPABASE_DB_URL não configurada no .env.local");
  process.exit(1);
}

const pasta = "supabase/migrations";
const arquivos = readdirSync(pasta).filter((f) => f.endsWith(".sql")).sort();

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
await client.query(`create table if not exists public._migracoes (
  nome text primary key, aplicada_em timestamptz not null default now())`);
await client.query(`alter table public._migracoes enable row level security`);

const { rows } = await client.query("select nome from public._migracoes");
const feitas = new Set(rows.map((r) => r.nome));

let aplicadas = 0;
for (const nome of arquivos) {
  if (feitas.has(nome)) {
    console.log(`= ${nome} (já aplicada)`);
    continue;
  }
  const sql = readFileSync(join(pasta, nome), "utf8");
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query("insert into public._migracoes (nome) values ($1)", [nome]);
    await client.query("commit");
    console.log(`✓ ${nome}`);
    aplicadas++;
  } catch (e) {
    await client.query("rollback");
    console.error(`✗ ${nome}: ${e.message}`);
    await client.end();
    process.exit(1);
  }
}
await client.end();
console.log(aplicadas ? `${aplicadas} migration(s) aplicada(s).` : "Banco já está atualizado.");
