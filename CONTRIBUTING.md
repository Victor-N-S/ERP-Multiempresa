# Contribuindo

1. Use Node.js 22+ e pnpm 11.
2. Crie uma branch curta com prefixo `codex/`, `feat/` ou `fix/`.
3. Preserve TypeScript estrito, isolamento por `organizationId`, valores monetários `Decimal` e movimentos compensatórios.
4. Não inclua segredos, dados pessoais reais nem regras fiscais presumidas.
5. Antes de abrir revisão, execute `pnpm lint`, `pnpm typecheck`, `pnpm test` e `pnpm build`.
6. Mudanças em fluxos críticos devem incluir teste unitário e atualização do cenário E2E quando aplicável.
7. Alterações de banco exigem migração Prisma versionada e estratégia de rollback.

Commits devem ser pequenos e descrever o efeito de negócio. Pull requests devem registrar risco, evidências de teste e impacto em segurança/fiscal.

## Sincronização obrigatória com o GitHub

Toda alteração concluída no projeto deve ser versionada no Git e enviada ao repositório `Victor-N-S/Projeto-ERP` no GitHub. O fluxo padrão é:

1. Atualizar a branch `main` local a partir de `origin/main`.
2. Criar uma branch de trabalho para a alteração.
3. Implementar e validar a mudança de acordo com o risco.
4. Criar um commit descritivo e enviar a branch ao GitHub.
5. Abrir um Pull Request para `main`, aguardar a aprovação das verificações automáticas e realizar o merge.
6. Confirmar que a cópia local e `origin/main` estão sincronizadas.

Nenhuma alteração de código, banco, configuração ou documentação deve permanecer somente no computador local.
