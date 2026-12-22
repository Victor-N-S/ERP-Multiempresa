# Matriz final de aceite do MVP

Revisão: 2026-08-01, após Etapa 023.

| # | Critério | Evidência | Estado |
|---|---|---|---|
| 1–2 | Empresa, usuários e permissões | Administração protegida, RBAC e papéis por organização | Aprovado |
| 3–4 | Clientes, fornecedores e produtos | API, validação estrita e interface web | Aprovado |
| 5–7 | Compra, recebimento e estoque | Transação real, lotes e saldo no E2E | Aprovado |
| 8–11 | Venda, pagamento, baixa e estorno | Venda FEFO, pagamento e cancelamento compensatório no E2E | Aprovado |
| 12 | Abrir e fechar caixa | Sessões transacionais validadas no E2E | Aprovado |
| 13–15 | Fluxo, títulos e orçamento | Entradas/saídas, liquidações e proposta versionada | Aprovado |
| 16 | Converter orçamento | Conversão em projeto auditada no E2E | Aprovado |
| 17–18 | OS e materiais | Execução, consumo FEFO e custo real | Aprovado |
| 19 | Concluir entrega | Ocorrência e destinatário registrados | Aprovado |
| 20–22 | Indicadores, relatórios e auditoria | Dashboard, CSV e trilha consultável | Aprovado |
| 23 | Fiscal simulado | Documento `QUEUED` em homologação com idempotência | Aprovado |
| 24 | Execução Docker | PostgreSQL, Redis e MinIO saudáveis | Aprovado localmente |
| 25 | Testes sem erros | Unitários, integração operacional, E2E e build | Aprovado |

## Resultado

Os 25 critérios do MVP foram atendidos no ambiente local fictício. Isso não representa homologação para produção fiscal. Os itens externos permanecem documentados em `operations/production-checklist.md`.
