# Adv Portal

Plataforma full-stack para operacao de escritorio juridico, com CRM, gestao de processos, prazos, financeiro, documentos, atendimento e recursos de IA (JULIA), incluindo busca de jurisprudencia.

## O que e o projeto

Este repositorio concentra:

- `apps/web`: front-end React + Vite (painel principal e landing).
- `apps/api`: API NestJS + Prisma (camada de negocio e integracoes).
- `docs`: notas de fluxo e deploy.
- `static`: interface HTML antiga (legado).
- `backend/examples`: snippets de integracao para conectores externos.

## Como funciona (visao geral)

1. O usuario usa a interface em `apps/web`.
2. A web chama endpoints REST em `/api/*`.
3. A API processa regras de negocio por modulo (CRM, processos, prazos, financeiro, documentos, chat, jurisprudencia).
4. Dados persistem via Prisma no banco local (SQLite no ambiente de desenvolvimento).
5. Integracoes externas entram por servicos especificos:
   - OpenRouter (respostas de IA).
   - DataJud e outras fontes (consulta/ingestao juridica).
   - n8n/webhooks (notificacoes e assinatura de documentos).
6. O modulo de jurisprudencia mantem um indice com snapshot em disco e sincronizacao automatica/agendada.

## Arquitetura rapida

- Front-end: React 19, React Router, Vite, Tailwind.
- Back-end: NestJS, Prisma, WebSocket gateway para chat (`/ws/chat`), scheduler com `node-cron`.
- Banco local dev: SQLite (schema em `apps/api/prisma/schema.prisma`).
- IA: servico JULIA em `apps/api/src/ai-rpa`.

## Setup local

### 1) Pre-requisitos

- Node.js 20+ (recomendado)
- npm 10+ (recomendado)

### 2) Variaveis de ambiente

Use `.env.example` como base:

```powershell
Copy-Item .env.example .env
```

Observacoes importantes:

- A API le `.env` do diretorio de execucao e tambem tenta `../../.env`.
- Para CORS, o codigo usa `CORS_ORIGINS` (a chave `ALLOWED_ORIGINS` do exemplo e legado).

### 3) Instalar dependencias

```bash
npm install
```

### 4) Preparar Prisma

```bash
npx prisma generate --schema apps/api/prisma/schema.prisma
npx prisma db push --schema apps/api/prisma/schema.prisma
```

### 5) (Opcional) Popular dados de exemplo

```bash
npm run seed:finance
```

### 6) Rodar API e web

Em terminais separados:

```bash
npm run dev:api
npm run dev:web
```

## URLs locais

- Web app: `http://localhost:5173`
- Landing: `http://localhost:5173/landing`
- API base: `http://localhost:3000/api`
- Health da API: `http://localhost:3000/api/health`
- Health operacional (juris): `http://localhost:3000/healthz`
- Metrics (Prometheus text): `http://localhost:3000/metrics`

## Modulos principais da API

- `auth`
  - `POST /api/auth/login`
  - `GET /api/auth/me`
  - `POST /api/auth/users`
  - `GET /api/auth/users`
- `crm` (cadastro e funil)
  - `GET/POST /api/crm/clients`
  - `GET/PUT/DELETE /api/crm/clients/:id`
  - `GET/POST /api/crm/leads`
  - `POST /api/crm/leads/:id/convert`
  - `GET/POST /api/crm/activities`
- `clients` (camada de elegibilidade/IA por cliente)
  - `GET /api/clients`
  - `GET /api/clients/:id/details`
  - `POST /api/clients/:id/eligibility/refresh`
  - `POST /api/clients/:id/eligibility/decide`
- `cases`
  - CRUD em `/api/cases`
  - atualizacoes em `/api/cases/:id/updates`
  - busca DataJud por OAB em `POST /api/cases/oab-search`
- `checklists`
  - templates em `/api/checklists/templates`
  - checklist por caso em `/api/cases/:id/checklist`
- `deadlines`
  - CRUD em `/api/deadlines`
  - scheduler diario para notificacoes D+7, D+15, D+30
- `finance`
  - `GET /api/finance/summary`
  - CRUD em `/api/finance/entries`
  - `GET /api/finance/categories`
- `documents`
  - templates e rascunho IA (`/api/documents/templates`, `/api/documents/draft`)
  - geracao PDF (`POST /api/documents/pdf`)
  - gestao de arquivos e assinatura (`/api/documents/files/*`)
- `chat`
  - threads/mensagens em `/api/chat/threads*`
  - resposta assistida por IA em `POST /api/chat/threads/:id/assistant`
- `ai-rpa` (endpoints diretos de IA)
  - `POST /api/ai/benefits/decide`
  - `POST /api/ai/benefits/suggest`
  - `POST /api/ai/documents/draft`
  - `POST /api/ai/chat/reply`
- `juris` (pesquisa de jurisprudencia com JULIA)
  - `POST /api/juris/search`
  - `POST /api/juris/ingest`
  - `POST /api/juris/sync`
  - `GET /api/juris/job/:id`
  - operacao: `/healthz` e `/metrics`

## Modulo Jurisprudencia (como funciona)

O modulo `apps/api/src/juris` implementa um pipeline de busca juridica:

1. Recebe descricao do caso e/ou palavras-chave.
2. Pode sincronizar/ingerir documentos de fontes externas (DataJud, Camara, Domicilio Judicial; outras fontes estao mapeadas para evolucao).
3. Faz recuperacao hibrida (texto + embeddings) com reordenacao.
4. Gera resposta com evidencias (`citations`) e guardrails de seguranca.
5. Mantem snapshot local do indice para sobreviver reinicios.
6. Exponibiliza metricas em `/metrics` e health em `/healthz`.

Pagina web correspondente: `/jurisprudencia`.

## Variaveis de ambiente mais relevantes

Consulte `.env.example` para a lista completa. Chaves mais usadas:

- Core API: `DATABASE_URL`, `PORT`, `CORS_ORIGINS`, `AUTH_REQUIRED`, `SECRET_KEY`
- IA geral: `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_BASE_URL`
- DataJud: `DATAJUD_API_KEY` ou `DATAJUD_APIKEY`, `DATAJUD_BASE_URL`, `DATAJUD_TRIBUNAL_ALIASES`
- Notificacoes: `N8N_WEBHOOK_URL`, `N8N_WEBHOOK_SECRET`
- Scheduler: `SCHEDULER_ENABLED`, `DEADLINE_NOTIFY_HOUR`, `DEADLINE_NOTIFY_TZ`
- Juris: `JURIS_*` (cache, auto ingest, fontes, cron, snapshot etc.)

## Estrutura do repositorio

```text
apps/
  api/          # NestJS + Prisma
  web/          # React + Vite
docs/
  flow.md       # fluxo do modulo juris
  deploy.md     # operacao/deploy do modulo juris
static/         # front legado em HTML (nao e a app principal)
backend/examples/ # snippets de conectores
```

## Front-end legado

A pasta `static/` contem paginas HTML antigas. O front oficial atual e `apps/web`.

## Referencias tecnicas

- Fluxo do modulo juris: `docs/flow.md`
- Deploy/operacao do juris: `docs/deploy.md`
- Backlog: `BACKLOG.md`
