# JurisHub Web

Landing page e aplicacao web do JurisHub.

## Como rodar

```bash
npm install
npm run dev
```

A landing fica em `http://localhost:5173/landing`.

## Onde trocar logos e assets

Os arquivos de marca ficam em `apps/web/public/brand`:

- `logo_centralizada.png` (obrigatorio)
- `logo-dark.svg` (opcional)
- `favicon.png` (opcional)
- `og.png` (opcional)

Se algum arquivo estiver ausente, a landing usa um placeholder com o nome da marca.

## Personalizar cores

As cores da landing estao em `apps/web/src/index.css`:

- `--brand-primary`
- `--brand-secondary`
- `--brand-bg`
- `--brand-soft`
- `--brand-card`
- `--brand-border`
- `--brand-text`
- `--brand-muted`

O modo escuro usa os mesmos tokens dentro do seletor `.dark`.

## Ajustar textos

A landing esta em `apps/web/src/pages/Landing.jsx`.

Campos para trocar:

- `CENTRALIZANDO O DIREITO COM INTELIGENCIA`
- `Tudo do escritorio juridico em um fluxo claro, elegante e intelegente.`
- `TEXTO_CTA_PRINCIPAL`
- `TEXTO_CTA_SECUNDARIO`

## SEO

As metas estao em `apps/web/index.html`.
