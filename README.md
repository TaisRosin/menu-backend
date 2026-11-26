# Menu Backend — Cardápio Digital

API NestJS com TypeORM e PostgreSQL para o cardápio e o CMS.

## Executar

Requer Node.js 22.12+ e PostgreSQL. Execute `npm install`, copie `.env.example` para `.env` e configure `DATABASE_URL`, `DATABSE_SCHEMA` (nome legado mantido por compatibilidade), `DATABASE_SYNCHRONIZE` e `PORT`.

No banco existente do projeto, mantenha `DATABASE_SYNCHRONIZE=false`. Antes de iniciar esta versão, execute:

```sh
npm run migrate:order-status
npm run start:dev
```

A migração renomeia o valor do enum `DELIVERY` para `DELIVERED` em transação, compara os registros antes/depois e reverte em caso de falha. A segunda execução não modifica dados. Pare instâncias antigas da API antes da migração. O script possui limites de espera por bloqueio e de execução de instruções.

Para um banco **novo e vazio** de desenvolvimento, use `DATABASE_SYNCHRONIZE=true` na primeira inicialização para criar as tabelas; depois volte para `false`. Nesse caso o enum já nasce atualizado. Não habilite sincronização automática sobre um banco existente com dados. As adequações anteriores de `category.displayOrder`, `product.vegetarian` e `product.isNew` já foram aplicadas ao banco do projeto.

## Contratos usados pelo CMS

- `/categories`, `/products` e `/spots`: consulta e CRUD, com validação e proteção de exclusão por vínculos.
- `GET /products?includeInactive=true`: inclui produtos inativos para administração; a consulta padrão mantém apenas ativos.
- `GET /guest-checks`: comandas abertas, com mesa e total acumulado calculado dos pedidos.
- `GET /guest-checks/:id`: detalhes e total, inclusive de comanda encerrada.
- `GET /orders?guestCheckId=<uuid>`: pedidos da comanda com itens e produtos.
- `PATCH /orders/:id/status`: corpo `{ "status": "DELIVERED" }`; aceita `NEW`, `PREPARING`, `READY` e `DELIVERED` em qualquer direção e altera somente o status.

Criação de pedidos/comandas e fechamento de comanda continuam disponíveis na API para o fluxo existente; o CMS não oferece essas operações. Preços exibidos nos itens vêm do registro do pedido, não do preço atual do produto.

## Verificação

```sh
npm run build
npm test -- --runInBand
npx eslint src/app.module.ts src/cases/guest-checks src/cases/orders
```

190 testes cobrem os cinco domínios com módulos HTTP isolados, sem exigir banco. A integração PostgreSQL foi conferida separadamente em tabelas temporárias com rollback. O teste e2e padrão do Nest não faz parte dessa suíte.

Não versionar `.env`, credenciais, `node_modules` ou `dist`. Nenhuma dependência foi adicionada na etapa de Comandas/Pedidos; a migração usa `pg`, já presente.
