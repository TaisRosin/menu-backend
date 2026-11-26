# Produtos — contrato e validação

- GET /products mantém a listagem de ativos; includeInactive=true inclui inativos para o CMS. categoryId filtra por UUID.
- POST e PATCH validam nome (trim, 1–60 caracteres), preço (0,01–99.999.999,99, até duas casas), URL HTTP(S), UUID e booleanos.
- vegetarian e isNew têm padrão false; active tem padrão true, respeitando false no cadastro.
- PATCH preserva omitidos; null remove picture, description e categoryId. Novo vínculo exige categoria ativa; o vínculo atual pode ser mantido se a categoria for desativada.
- DELETE /products/:id retorna 204, 404 quando ausente e 409 se houver item de pedido referenciando o produto.

## Banco

Em 26/11/2026 foram adicionadas somente as colunas vegetarian e isNew, boolean NOT NULL DEFAULT false, à tabela product. A operação foi transacional, sem synchronize global, com comparação dos demais campos antes/depois: os 39 produtos existentes foram preservados. Não foram inferidos indicadores a partir do nome dos produtos.

O modelo TypeORM declara os mesmos padrões para instalações novas. O teste de integração utilizou tabelas temporárias copiadas da estrutura existente; as gravações de teste foram revertidas. O teste de vínculo usou FK real em tabela temporária, e a FK existente order_item.product_id foi conferida sem cascata.

## Verificação

- npm run build
- npx eslint "src/cases/products/**/*.ts"
- npm test -- --runInBand --runTestsByPath src/cases/products/product.spec.ts src/cases/categories/category.spec.ts

118 testes HTTP aprovados (62 de Produtos e 56 de Categorias). Os testes Jest não importam AppModule nem conectam ao banco. A validação complementar com PostgreSQL conferiu CRUD, decimal, filtros, remoção de campos, vínculo inativo preservado, exclusão bloqueada por FK e preservação de registros. Fluxos visuais conferidos no CMS em desktop e largura de 390 px.
