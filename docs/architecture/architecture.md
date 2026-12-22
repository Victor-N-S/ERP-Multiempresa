# Arquitetura

O ERP é um monólito modular em monorepo. `apps/web` apresenta a interface Next.js; `apps/api` expõe REST/OpenAPI; `apps/worker` processa filas BullMQ. PostgreSQL é a fonte oficial, Redis suporta filas e MinIO representa armazenamento S3 local.

Toda operação autenticada carrega usuário, sessão, organização, filial e permissões. Entidades operacionais têm `organization_id`. Estoque, financeiro, auditoria e fiscal usam eventos ou movimentos compensatórios em vez de exclusão.

## Contexto

```text
Usuários -> Web -> API -> PostgreSQL
                    |-> Redis/BullMQ -> Worker -> provedores
                    |-> S3/MinIO
```
