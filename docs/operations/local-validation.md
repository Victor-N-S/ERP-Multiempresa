# Validação local

Última execução: 2026-08-01.

## Infraestrutura validada

- Docker Engine 29.6.2 e Docker Compose 5.3.1.
- PostgreSQL 17 saudável, migração `0001_initial` aplicada e seed executado.
- Redis 7 saudável com `PONG` e job BullMQ processado.
- MinIO saudável via HTTP.

## Aplicação validada

- Web e API responderam HTTP 200; OpenAPI disponível e readiness do PostgreSQL respondeu `ready`.
- Sessões opacas: login, cookie, autenticação, logout e revogação aprovados.
- RBAC: anônimo recebe 401, usuário sem permissão recebe 403 e administrador recebe 200.
- Validação: corpos inválidos e campos desconhecidos recebem 400.
- Isolamento multiempresa: organização derivada da sessão, filtros explícitos e referências cruzadas rejeitadas nos fluxos críticos de compras, estoque e vendas.
- Cenário E2E real aprovado para cadastros, compra/recebimento, estoque, caixa, venda/estorno, entrega, financeiro, orçamento/projeto/OS, fiscal simulado, dashboard, auditoria e CSV.
- Lint, TypeScript, 18 testes automatizados e builds de produção aprovados.

## Classificação

MVP técnico validado localmente. Não homologado para produção fiscal. Consulte `production-checklist.md` e `../known-limitations.md` antes de qualquer implantação externa.
