# ERP Alan

ERP multiempresa para floricultura, jardinagem e paisagismo.

## Requisitos

- Node.js 22 ou superior
- pnpm 11
- Docker com Docker Compose (recomendado para PostgreSQL, Redis e MinIO)

## Início rápido

1. Copie `.env.example` para `.env`.
2. Execute `pnpm install`.
3. Execute `docker compose up -d`.
4. Execute `pnpm db:generate`, `pnpm db:migrate` e `pnpm db:seed`.
5. Execute `pnpm dev`.

Web: `http://localhost:3000`  
API: `http://localhost:3001/api/v1`  
OpenAPI: `http://localhost:3001/api/docs`
Readiness: `http://localhost:3001/api/v1/health/ready`

Credenciais fictícias do seed:

- Administrador: `admin@alan.local` / `Alan@123456`
- Visualizador restrito: `viewer@alan.local` / `Viewer@123456`

Altere ou remova essas credenciais fora do ambiente local.

## Compartilhamento temporário pelo VS Code

Para demonstrar o ERP com VS Code Dev Tunnels, encaminhe as portas `3000` (interface) e `3001` (API). Não exponha PostgreSQL, Redis ou MinIO.

Depois de tornar os dois túneis públicos, configure o `.env` local com os endereços gerados:

```env
CORS_ORIGIN=http://localhost:3000,https://ENDERECO-PUBLICO-DA-PORTA-3000
NEXT_PUBLIC_API_URL=https://ENDERECO-PUBLICO-DA-PORTA-3001/api/v1
```

Recompile a interface após alterar `NEXT_PUBLIC_API_URL`, reinicie a API com o novo `CORS_ORIGIN` e mantenha o VS Code e os serviços locais em execução. Os endereços reais são temporários e devem permanecer somente no `.env`, que não é versionado.

No primeiro acesso, o Microsoft Dev Tunnels pode mostrar um aviso de segurança. O visitante deve conferir o endereço e selecionar `Continuar` para abrir o ERP.

## Qualidade

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Com a API e a infraestrutura ativas, execute o cenário ponta a ponta:

```sh
pnpm --filter @alan/api test:e2e
```

O roteiro cria somente dados fictícios com identificadores únicos e valida compra, venda, caixa, financeiro, paisagismo, entrega, fiscal, auditoria e segurança.

## Documentação

- Arquitetura e diagramas: `docs/architecture/`
- Matriz final de aceite: `docs/acceptance-matrix.md`
- Implantação local/produção: `docs/deploy.md`
- Backup e recuperação: `docs/operations/backup-recovery.md`
- Integração fiscal: `docs/fiscal/integracao-fiscal.md`
- Checklist de produção: `docs/operations/production-checklist.md`

## Segurança e fiscal

Não use os segredos de exemplo em produção. A emissão fiscal real permanece bloqueada até configuração e homologação com especialista fiscal.

O estado da validação local e as pendências de produção estão em `docs/operations/local-validation.md` e `docs/operations/production-checklist.md`.
