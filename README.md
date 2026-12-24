# Minha Linha

App web instalável (PWA), pensado para o celular, para motoristas de coleta e entrega: o motorista informa a lista do dia, o app monta a rota na ordem da lista (a de carregamento do caminhão) e conduz uma a uma, abrindo o Waze ou o Google Maps.

Em construção.

## Stack

Next.js (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui · Vitest · Playwright

## Como rodar

Requisitos: Node 24 e pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:3000
pnpm lint
pnpm typecheck
pnpm test         # testes unitários (Vitest)
pnpm test:e2e     # testes de ponta a ponta (Playwright)
pnpm build
```

Variáveis de ambiente: copie `.env.example` para `.env.local` e preencha. Nunca versione o `.env.local`.
