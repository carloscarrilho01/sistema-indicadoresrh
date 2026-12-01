# Painel de Indicadores de RH — talent.rh

Implementação do PRD (`../PRD — Painel de Indicadores de RH (talent.rh).md`).
Stack: Next.js 16 (App Router) + Supabase (Postgres, Auth, RLS) + Tailwind 4 + Recharts.

## Status — Fase 1: Base + Desligamento

| Item do PRD | Situação |
| --- | --- |
| Empresas (multiempresa), usuários e perfis (admin talent.rh, RH, gestor, sócio) | ✅ |
| Áreas, cargos, colaboradores, importação CSV/Excel | ✅ |
| Headcount mensal informado pelo RH (com fallback pelo cadastro) | ✅ |
| Registro de desligamento + link único da pesquisa (e-mail / mensagem para WhatsApp) | ✅ |
| Pesquisa pública sem login, mobile-first, anônima ou identificada, com aviso LGPD | ✅ |
| Validade configurável do link + sinalização de lembrete após 3 dias (RF-DS02) | ✅ (lembrete manual; envio automático depende de provedor de e-mail) |
| Mínimo de 3 respostas por recorte (RF-DS04) | ✅ (aplicado no banco, via RPC) |
| Indicadores: turnover, voluntário, precoce, motivos, notas por dimensão, eNPS, taxa de resposta, tempo de casa | ✅ |
| Painel com filtros por período e área, metas com cor + ícone + texto | ✅ |
| Notas da entrevista qualitativa visíveis só para RH; registro de acesso (LGPD) | ✅ |
| Exportação PDF / Excel | ⏳ Fase 4 |

## Status — Fase 2: R&S

| Item do PRD | Situação |
| --- | --- |
| RF-RS01 Abrir vaga (cargo, área, gestor, motivo, tipo, faixa salarial, abertura, prazo, posições, custos) | ✅ |
| RF-RS02 Status da vaga com histórico de mudanças e data | ✅ (gatilho no banco) |
| RF-RS03 Candidatos com origem, kanban por etapas (arrastar e soltar + seletor para celular/teclado) | ✅ |
| RF-RS04 Motivo de reprovação/desistência por etapa | ✅ |
| RF-RS05 "Contratado" cria o colaborador automaticamente; vaga fecha ao preencher as posições | ✅ |
| RF-RS06 Vaga de substituição vinculada ao desligamento (botão na ficha do desligamento) | ✅ |
| RF-RS07 Alerta de vaga fora do SLA (lista de vagas e painel principal) | ✅ |
| Etapas do funil editáveis por empresa (renomear, incluir, reordenar, excluir) | ✅ |
| Indicadores: vagas abertas, tempo de fechamento, % SLA, conversão por etapa, candidatos/vaga, fonte que mais contrata, aceite de proposta, retenção 90 dias, custo por contratação | ✅ |
| LGPD: anonimização de candidatos não contratados após 12 meses (configurável) | ✅ (pg_cron diário) |
| Gestor comentar nas vagas | ⏳ próxima iteração |

## Status — Fase 3: Onboarding

| Item do PRD | Situação |
| --- | --- |
| RF-ON01 Contratado no R&S entra automaticamente; início manual também disponível | ✅ |
| RF-ON02 Modelo de trilha (padrão do PRD, por empresa e por cargo) com responsável, prazo relativo à admissão e status | ✅ |
| RF-ON03 "Minhas pendências" para RH, gestor e sócio, com tarefas atrasadas destacadas | ✅ (gestor conclui as tarefas do próprio time) |
| RF-ON04 Pesquisas de 30/60/90 dias por link, liberadas na data do marco | ✅ (lista "Pesquisas para enviar"; envio é manual por e-mail/WhatsApp) |
| RF-ON05 Participação no encontro de integração | ✅ (tarefa do tipo "integração") |
| Indicadores: em andamento, conclusão no prazo, atrasadas por responsável, satisfação 30/60/90, participação na integração, retenção 90 dias | ✅ |
| Painel principal: bloco "Integração" e alerta de tarefas atrasadas | ✅ |

## Status — Fase 4: Endomarketing + painel consolidado + relatórios

| Item do PRD | Situação |
| --- | --- |
| RF-EM01 Calendário em visão mês, ano e lista, com filtro por categoria e status | ✅ |
| RF-EM02 Ação com título, data, categoria, público, responsável, canal, orçamento previsto e realizado | ✅ (público-alvo automático pelos ativos) |
| RF-EM03 Biblioteca de 25 datas comemorativas (incl. Dia das Mães/Pais e campanhas do mês) + datas próprias | ✅ |
| RF-EM04 Aniversariantes e tempo de casa do mês | ✅ |
| RF-EM05 Status e lembrete X dias antes | ✅ (no calendário, na ação e no painel) |
| RF-EM06 Participantes + pesquisa rápida pós-ação (nota 1–5 + comentário) por link | ✅ |
| RF-EM07 Fotos e materiais da ação | ✅ (Storage privado, links temporários) |
| Indicadores: realizadas vs planejadas, adesão, satisfação, orçamento, custo por participante, ações por categoria | ✅ |
| RF-DB01 Filtros por período, área e empresa | ✅ |
| RF-DB02 Metas configuráveis por indicador, status com cor + ícone + texto | ✅ (Empresas → Metas) |
| RF-DB03 Clique no indicador abre a lista de registros | ✅ (cartões com link) |
| RF-DB04 Relatório mensal em PDF com identidade visual | ✅ (`/relatorio` → "Baixar PDF") |
| Exportação Excel (resumo + turnover + colaboradores, desligamentos, vagas, candidatos, onboarding, endomarketing) | ✅ (`/exportar`, registrada no log LGPD) |
| Próximos 30 dias e alertas consolidados | ✅ |

## Como rodar

1. **Criar o projeto no Supabase** (supabase.com → New project, região *South America (São Paulo)*).
2. **Criar o banco:** Supabase → *SQL Editor* → colar e rodar todo o arquivo
   `supabase/migrations/0001_fase1_base_desligamento.sql`.
3. **Desativar cadastro público:** *Authentication → Sign In / Providers* → desmarque
   "Allow new users to sign up" (os usuários são criados pelo sistema).
4. **Criar o primeiro usuário:** *Authentication → Users → Add user* (marque "Auto Confirm").
   O **primeiro** usuário criado vira automaticamente **admin talent.rh**.
5. **Variáveis:** copie `.env.example` para `.env.local` e preencha (Project Settings → API Keys).
6. Rodar:
   ```bash
   npm install
   npm run dev
   ```
   Abra http://localhost:3000, entre com o usuário do passo 4, vá em **Empresas e usuários** e crie a primeira empresa.

## Estrutura

```
src/
  proxy.ts                      # sessão Supabase + redireciona quem não está logado
  lib/contexto.ts               # usuário, empresa selecionada e papel
  lib/indicadores/turnover.ts   # fórmulas de rotatividade (funções puras)
  app/login/                    # tela de login (capa)
  app/p/[token]/                # pesquisa pública de desligamento
  app/(app)/                    # área logada: painel, desligamentos, colaboradores, headcount, cadastros, empresas
supabase/migrations/            # schema, RLS e RPCs
```

## Segurança e LGPD

- Todas as tabelas têm `empresa_id` e **RLS**: cada usuário só enxerga as empresas em que é membro
  (o admin talent.rh enxerga todas). Gestor vê apenas colaboradores/desligamentos da própria área.
- Respostas individuais, convites e notas de entrevista: só RH/admin.
- Indicadores da pesquisa saem de uma função no banco que só devolve agregados com ≥ 3 respostas.
- Resposta anônima não guarda vínculo com o desligamento — só área, faixa de tempo de casa e mês.
- `SUPABASE_SECRET_KEY` só é usada no servidor, para criar logins de novos usuários.

## Fórmulas (PRD)

- Turnover mensal = ((admissões + desligamentos) ÷ 2) ÷ headcount médio
- Turnover voluntário = pedidos de demissão ÷ headcount médio
- Turnover precoce = saídas com menos de 90 dias de casa ÷ admissões do período
- eNPS = % promotores (9–10) − % detratores (0–6)
- Headcount médio: valor informado pelo RH; se ausente, média de ativos no início e no fim do mês.
