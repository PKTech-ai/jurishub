# Deploy e Operacao - Juris

## 1) Segredos

Guardar em Secret Manager (nao em repo/log):
- `OPENROUTER_API_KEY`
- `DATAJUD_APIKEY` (ou `DATAJUD_API_KEY`)
- `CNJ_SSO_TOKEN_URL`
- `DJE_CLIENT_ID`
- `DJE_CLIENT_SECRET`
- `COURTLISTENER_API_TOKEN` (opcional)
- `JURIS_REDIS_URL` (opcional)

## 2) Infra recomendada

- API Node/Nest em container.
- Redis para cache e controle de burst.
- Postgres para trilha de auditoria e metadados textuais.
- Object storage (S3/MinIO) para artefatos.
- Search cluster (OpenSearch BM25 + kNN) ou servico Faiss separado.
- OCR microservico Python (`ocrmypdf` + `PyMuPDF`) com fila.

## 3) Parametros operacionais

- DataJud: limitar em `120 req/min` por credencial (`JURIS_DATAJUD_RPM`).
- Ativar circuit breaker por fonte externa.
- Retry/backoff apenas em `429/5xx`.
- Cache TTL default: `JURIS_CACHE_TTL_SECONDS=300`.
- Snapshot persistente do indice: `JURIS_INDEX_SNAPSHOT_PATH` em volume duravel.
- Bootstrap automatico em indice vazio: `JURIS_AUTO_INGEST_ON_EMPTY=1` + fontes em `JURIS_AUTO_SYNC_SOURCES`.
- Fontes implementadas no auto-sync atual: `datajud`, `camara`, `domicilio-judicial` (demais entram como `TODO/skipped`).
- Cooldown de bootstrap para evitar bursts sem dados: `JURIS_AUTO_INGEST_BOOTSTRAP_COOLDOWN_MS` (default 60000).
- Incremental agendado: `JURIS_AUTO_INGEST_SCHEDULED=1`, `JURIS_AUTO_INGEST_CRON`, `JURIS_AUTO_INGEST_TZ`.
- Camara: configure `JURIS_CAMARA_URLS` (lista CSV de endpoints).
- Domicilio: configure `JURIS_DOMICILIO_ON_BEHALF_OF` (+ filtros opcionais em `JURIS_DOMICILIO_FILTROS_JSON`).
- Monitorar p95/p99 por etapa (sanitize/hybrid/rerank/validate/generate/total).

## 4) Compliance e contratos

- Aplicar `license gates` por fonte antes de ingestao.
- Bloquear uso comercial de fontes com vedacao contratual.
- Registrar aceite juridico das fontes em governanca interna.
- LGPD:
  - nao persistir PII desnecessaria;
  - anonimizar/hashing em trilhas de consulta;
  - politica de retencao e descarte.
- CNJ 615:
  - auditoria de uso;
  - monitoramento de qualidade e risco;
  - controles de rastreabilidade de evidencias.

## 5) Alertas recomendados

Criar alertas para:
- `juris_stage_latency_ms_p95` acima do SLA por 5 min;
- `juris_http_errors_total{code="429"}` acima do baseline;
- `juris_http_errors_total{code=~"5.."}` acima do baseline;
- `juris_circuit_breaker_trips_total` > 0 em janela curta;
- `juris_invalid_citations_total` > 0 em ambiente de teste.

## 6) Rollout

1. Deploy da API com modulo `juris`.
2. Rodar smoke de conectores sem credenciais (esperar skip controlado).
3. Rodar smoke com credenciais de homologacao.
4. Iniciar ingestao parcial (`source=manual` e `source=datajud` com query pequena).
5. Validar `/healthz` e `/metrics`.
6. Liberar UI `/jurisprudencia` gradualmente.
7. Validar estado da automacao em `/healthz` (`auto_ingest` e `persistence`).
8. (Opcional) Forcar sync imediato multifonte via `POST /api/juris/sync` antes do go-live.

## 7) Rebuild sem downtime

Para reindex completo:
- chamar `POST /api/juris/ingest` com `rebuild=true`;
- aguardar `GET /api/juris/job/:id` status `completed`;
- rollback: job falha descarta indice staging automaticamente.

Para evitar lacuna de dados no restart:
- manter `JURIS_INDEX_SNAPSHOT_PATH` em disco/volume persistente;
- manter `JURIS_AUTO_INGEST_SCHEDULED` ativo para captura incremental.
