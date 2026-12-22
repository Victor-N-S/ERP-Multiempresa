# Implantação

## Ambiente local

1. Copie `.env.example` para `.env` e mantenha os valores fictícios somente localmente.
2. Execute `pnpm install` e `docker compose up -d`.
3. Execute `pnpm db:generate`, `pnpm db:migrate` e `pnpm db:seed`.
4. Execute `pnpm dev`.
5. Confirme `/api/v1/health`, `/api/v1/health/ready`, web, Redis e MinIO.

## Produção

Use imagens imutáveis, PostgreSQL/Redis/S3 gerenciados, proxy TLS, segredos em cofre e migração como etapa controlada antes da troca de tráfego. Execute smoke tests e mantenha rollback para a versão anterior da aplicação. Migrações destrutivas exigem estratégia expand/contract.

Não habilite `FISCAL_ENVIRONMENT=production` sem provedor, certificado, regras tributárias e aprovação contábil/fiscal. Consulte o checklist de produção.
