# CLAUDE.md — Painel de Indicadores de RH (talent.rh)

Sistema web multiempresa em que o RH registra e acompanha **R&S, desligamento, onboarding e endomarketing** e vê os
indicadores de cada frente num painel executivo. Especificação completa no PRD:
`../PRD — Painel de Indicadores de RH (talent.rh).md`. Interface, textos, commits e comentários **em português**.

@AGENTS.md

## Estado atual (2026-11-30)

As 4 fases do PRD estão implementadas, com migrations aplicadas no Supabase e código publicado:

| Fase | Conteúdo | Migrations |
| --- | --- | --- |
| 1 | Base multiempresa (empresas, usuários, áreas, cargos, colaboradores, importação CSV, headcount) + Desligamento (registro, pesquisa por link, turnover) | 0001, 0002 |
| 2 | R&S: vagas, funil editável, kanban de candidatos, contratação → colaborador, SLA, indicadores | 0003, 0004 |
| 3 | Onboarding: modelos de trilha, tarefas, "minhas pendências", pesquisas 30/60/90 | 0005, 0006 |
| 4 | Endomarketing (calendário, datas comemorativas, pesquisa pós-ação, anexos), painel consolidado com metas, relatório PDF, exportação Excel | 0007 |

O status por requisito (RF-xx) está no `README.md`.

## Stack

- **Next.js 16.4** (App Router, Turbopack, React 19.3) + TypeScript + **Tailwind CSS 4**
- **Supabase** (Postgres + Auth + Storage), `@supabase/ssr` e `@supabase/supabase-js`
- Recharts (gráficos), Zod (validação das pesquisas públicas), PapaParse (CSV), ExcelJS (exportação), lucide-react (ícones)
- Deploy na **Vercel**, com publicação automática a cada push no `main`

## Comandos

```bash
npm run dev          # http://localhost:3000
npm run build        # build de produção (sempre rodar antes de dar a tarefa como pronta)
npx tsc --noEmit     # checagem de tipos
npx eslint src       # lint
npx next typegen     # gera os tipos de rota (PageProps/LayoutProps) após criar rotas novas
npm run db:migrar    # aplica supabase/migrations/*.sql pendentes (usa SUPABASE_DB_URL do .env.local)
```

**Windows/PowerShell desta máquina:** Node, Git e GitHub CLI foram instalados via winget durante a sessão. Em cada
comando PowerShell, recarregar o PATH antes:
`$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`.
O projeto fica dentro do OneDrive (Área de Trabalho), o que deixa o `node_modules` lento de sincronizar.

## Variáveis de ambiente (`.env.local`, nunca commitar; modelo em `.env.example`)

| Variável | Uso |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave pública (publishable/anon) |
| `SUPABASE_SECRET_KEY` | chave secreta, **só no servidor** (`src/lib/supabase/admin.ts`, para criar logins de usuários) |
| `SUPABASE_DB_URL` | conexão Postgres (Session pooler), **só local**, para `npm run db:migrar`. Caracteres especiais da senha precisam ir codificados na URL (`@` → `%40`) |
| `NEXT_PUBLIC_SITE_URL` | opcional: base dos links de pesquisa; sem ela, usa o host da requisição (`src/lib/origem.ts`) |

## Arquitetura

```
src/
  proxy.ts                         # (antigo middleware) renova a sessão; rotas públicas: /login e /p/*
  lib/
    supabase/server.ts | admin.ts  # cliente com cookies do usuário | cliente com chave secreta (só server actions)
    contexto.ts                    # getContexto(): usuário, empresas, empresa atual (cookie empresa_id), papel
                                   # exigirEmpresa() / exigirEdicao() fazem a guarda das páginas e actions
    formato.ts                     # datas dd/mm/aaaa, %, R$, rótulos de enums (todos em PT)
    periodo.ts                     # lerPeriodo(?de=aaaa-mm&ate=aaaa-mm), padrão últimos 12 meses
    metas.ts                       # metas por indicador (empresas.config.metas) + avaliar() → status cor+ícone+texto
    origem.ts                      # URL base para links de pesquisa
    indicadores/
      turnover.ts | rs.ts | onboarding.ts | endomarketing.ts   # fórmulas PURAS do PRD (testáveis)
      consolidado.ts               # carrega + calcula tudo (usado pelo painel, relatório e exportação)
  components/ui.tsx                # Cabecalho, CartaoKpi, SeloStatus, Aviso, Vazio
  components/form-acao.tsx         # FormAcao (form ligado a server action) e BotaoAcao
  components/copiar-link.tsx       # copiar link / e-mail / mensagem WhatsApp
  app/
    login/                         # capa (marinho + quartos de círculo)
    (app)/                         # área logada com sidebar
      page.tsx                     # painel executivo consolidado
      vagas/ desligamentos/ onboarding/ endomarketing/ colaboradores/ headcount/ cadastros/ empresas/
      graficos.tsx                 # GraficoTurnover, GraficoBarrasH (Recharts)
    p/[token]  p/o/[token]  p/a/[token]   # pesquisas públicas: desligamento, onboarding 30/60/90, pós-ação
    relatorio/                     # relatório mensal A4 (imprimir → "Salvar como PDF")
    exportar/route.ts              # GET → .xlsx (só RH/admin; registra em registro_acesso)
supabase/migrations/               # 0001…0007, aplicadas na ordem e registradas em public._migracoes
scripts/migrar.mjs                 # runner de migrations
```

## Modelo de segurança (não quebrar)

- **Toda tabela tem `empresa_id` e RLS.** Funções auxiliares no banco: `is_admin_talent()`, `papel_na_empresa(eid)`,
  `pode_ler(eid)`, `pode_editar(eid)` (RH ou admin) e `pode_ler_area(eid, area)` (o gestor só vê a própria área).
- Papéis: `admin` (perfis.is_admin_talent, vê todas as empresas), `rh`, `gestor` (preso a uma `area_id`) e `socio`.
  **O primeiro usuário criado no Auth vira admin talent.rh** (gatilho `criar_perfil`).
- Pesquisas públicas funcionam **só por RPC `security definer` com token** (`obter_*` / `responder_*`). O anônimo não
  tem acesso direto a nenhuma tabela.
- **LGPD:** os indicadores de pesquisa saem de RPCs que só devolvem agregados com **≥ 3 respostas**. Resposta anônima
  não guarda vínculo com a pessoa. Notas de entrevista e comentários ficam visíveis só para RH. Visualização de
  resposta identificada e exportação ficam registradas em `registro_acesso`. Candidatos não contratados são
  anonimizados após 12 meses (pg_cron diário `anonimizar-candidatos`).
- Funções internas (gatilhos, seeds) têm `revoke execute` de `public/anon/authenticated` (migration 0006). Toda
  função nova chamável pela API precisa de `revoke all … from public` + `grant execute` explícito.
- Storage: bucket privado `endomarketing`, caminho `<empresa_id>/<acao_id>/<arquivo>`. As policies usam
  `empresa_do_caminho(name)`. Exibir arquivos só com `createSignedUrls`.
- Tudo que é gravado passa por server actions que chamam `exigirEdicao()` e filtram por `empresa_id`.

## Convenções e armadilhas desta versão

- **Next 16:** `middleware` virou `src/proxy.ts`. `cookies()`, `headers()`, `params` e `searchParams` são **sempre
  async**. Os tipos globais `PageProps<"/rota">` e `LayoutProps<"/">` vêm do `next typegen`. Ler `node_modules/next/dist/docs/`
  antes de usar uma API nova.
- `cacheComponents` e `partialPrefetching` estão **desligados** no `next.config.ts`: o app é 100% autenticado.
  Se forem ligados, toda leitura de dados precisa de `<Suspense>`.
- `serverActions.bodySizeLimit` e `proxyClientMaxBodySize` ficam em `26mb`, por causa do upload de anexos.
- **React 19 limpa formulários após cada action**, inclusive quando dá erro. Por isso `FormAcao` e os formulários de
  pesquisa fazem `preventDefault` e chamam `startTransition(() => formAction(fd))`. Manter esse padrão.
- O lint do React Compiler proíbe `setState` síncrono em `useEffect` e `Date.now()` no render. Usar `useOptimistic`
  (kanban, tarefas) e derivar datas de `hoje`.
- Tailwind 4: `@apply` não aceita classes próprias. Os componentes `.campo`, `.btn-primario`, `.cartao`, `.tabela`
  ficam em `globals.css`, e as cores são tokens no `@theme`.
- **Acessibilidade (requisito do cliente, sócio daltônico):** nenhum status só por cor. Usar sempre
  `SeloStatus`/`avaliar()`, que entregam cor + ícone + texto.
- Gráficos: uma série em azul-aço `#5b7489`, grade discreta, tooltip, barras com ponta arredondada, sem eixo duplo e
  com "Ver tabela" como alternativa acessível.
- Datas no banco em `aaaa-mm-dd` e na tela em `dd/mm/aaaa` (`dataBR`/`paraISO`). Valores em R$ aceitam "2.500,50".
- Joins do supabase-js voltam com tipo genérico: usar `as unknown as {...}` na leitura.
- Ao criar uma migration: novo arquivo `supabase/migrations/000N_nome.sql`, rodar `npm run db:migrar`, nunca editar
  uma migration já aplicada.

## Paleta (PRD, valores aproximados)

marinho `#0E1626` (menu, títulos, capas) · aço `#5B7489` (série principal) · ardósia `#475C73` (botões, ativo) ·
névoa `#8FA1B2` (bordas) · fundo `#F3F5F8` · status: ok `#2a6f6b`, atenção `#8a5a12`, crítico `#9c4430`.
Tipografia: Inter na interface; Cormorant Garamond só nas capas (login, relatório).

## Fórmulas principais (PRD)

- Turnover = ((admissões + desligamentos) ÷ 2) ÷ headcount médio. O headcount informado pelo RH tem prioridade;
  senão, usa a média de ativos no início e no fim do mês pelo cadastro.
- Turnover voluntário = pedidos de demissão ÷ headcount. Precoce = saídas < 90 dias ÷ admissões do período.
- eNPS = % de notas 9–10 − % de notas 0–6.
- Conversão do funil usa `candidatos.ordem_max` (etapa mais avançada). Reordenar etapas só pelas RPCs
  `reordenar_etapas` / `excluir_etapa`, que mantêm o `ordem_max` coerente.
- Retenção 90 dias = admitidos há 90+ dias que seguiam ativos no 90º dia.
- Onboarding no prazo = tarefas concluídas até o prazo ÷ tarefas já vencidas.
- Endomarketing: execução = realizadas ÷ ações com data até hoje; satisfação só de ações com ≥ 3 respostas.

## Testes

Não há suíte automatizada no repositório. A validação feita até aqui:
1. Fórmulas puras testadas com cenários calculados à mão (`node arquivo.ts`, já que o Node 26 roda TypeScript direto).
2. Testes de integração no banco real com uma **empresa temporária "[TESTE] …"**, apagada no fim via `SUPABASE_DB_URL`.
3. Renderização com sessão logada: login em `/auth/v1/token`, cookie `sb-<ref>-auth-token=base64-<json>` e `fetch` das páginas.
4. `next build` de produção.
Próximo passo sugerido: transformar esses testes em Vitest.

## Infraestrutura

- **Supabase:** projeto `dggutjquvxkeftnmxzyr`, região **ca-central-1 (Canadá)**. Há ~300 ms por consulta a partir do Brasil.
- **GitHub:** `carloscarrilho01/sistema-indicadoresrh`, branch `main`. ⚠️ O repositório está **público** por escolha
  do usuário (pediu para publicar mesmo assim). Não há segredos versionados; `.env*` está no `.gitignore` e no `.vercelignore`.
- **Vercel:** time **carrilhoDev** (`team_oSilVebIgCQg8LuVwKc7uD0N`), projeto `sistema-indicadoresrh`
  (`prj_fFv0l4ZYF4KuDnDxmAGdtbnFEEIL`), Node 24.x, funções em **yul1 (Montreal)** via `vercel.json`, perto do banco.
  URL de produção: `https://sistema-indicadoresrh-carrilho-dev.vercel.app`.
  A proteção Vercel Authentication fica **só nos previews**; a produção é aberta para os links de pesquisa funcionarem.
  Variáveis configuradas no projeto: URL, publishable e secret (a secret como "sensitive").
- Usuário admin inicial: o e-mail do dono do projeto (senha provisória fraca, **trocar**).

## Pendências / próximos passos

- [ ] **Trocar credenciais expostas na conversa de desenvolvimento:** senha do banco, `SUPABASE_SECRET_KEY` (atualizar
      também na Vercel) e a senha do usuário admin.
- [ ] Decidir se o repositório do GitHub fica privado.
- [ ] Migrar o Supabase para **sa-east-1 (São Paulo)**: o PRD pede hospedagem no Brasil e a latência cai muito.
      Depois mudar `vercel.json` para `gru1`.
- [ ] Envio automático de e-mail (convites de pesquisa, lembrete de 3 dias, marcos 30/60/90). Falta provedor
      (ex.: Resend/SMTP); hoje o envio é manual (copiar link / mailto / WhatsApp).
- [ ] Comentários do gestor nas vagas (PRD: "gestor vê e comenta suas vagas").
- [ ] Domínio próprio e `NEXT_PUBLIC_SITE_URL`.
- [ ] Testes automatizados (Vitest) para `src/lib/indicadores/*`.
- [ ] Questões em aberto do PRD: modelo de negócio (uso interno x SaaS), cliente piloto, pesquisa anônima por padrão
      (implementado como configurável, padrão anônimo), WhatsApp automático, validação dos hex da paleta.
