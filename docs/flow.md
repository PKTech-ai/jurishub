# Fluxo do modulo Juris

```mermaid
flowchart TB
  C[Conectores] --> E[ETL/OCR/chunks]
  E --> O[(Object)]
  E --> T[(Postgres)]
  E --> S[(OpenSearch BM25)]
  E --> V[(kNN/Faiss)]
  E --> P[(Snapshot em Disco)]
  P --> H
  J[Cron Incremental DataJud] --> C
  Q[Query] --> H[Hybrid+RRF]
  H --> R[Rerank]
  R --> L[OpenRouter]
  L --> A[Resposta+Evidencias]
  A --> D[Auditoria+KPIs]
```

## Notas de implementacao atual

- `Object`, `OpenSearch` e `Faiss` estao representados na arquitetura alvo; no ambiente atual o indice ativo usa cache local + snapshot em disco para sobreviver a restart.
- OCR recomendado: microservico Python com `ocrmypdf` + `PyMuPDF` (TODO de integracao produtiva).
- Rebuild sem downtime: suportado via indice de staging + commit atomico.
- Bootstrap automatico: se o indice estiver vazio e DataJud configurado, a busca tenta auto-ingest antes de bloquear.
- Incremental automatico: cron multifonte configuravel por env (`JURIS_AUTO_SYNC_SOURCES`, `JURIS_AUTO_INGEST_*`).
