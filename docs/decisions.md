# Decisões arquiteturais

## ADR-001 — Monólito modular

O MVP será entregue como monólito modular, separado nos processos web, API e worker. A escolha reduz complexidade operacional e preserva limites de domínio para evolução futura.

## ADR-002 — Sessões opacas

A autenticação usa token aleatório em cookie protegido. Somente o hash é persistido, permitindo revogação imediata sem guardar JWT no navegador.

## ADR-003 — Multiempresa desde a fundação

Entidades operacionais recebem `organization_id`. Consultas são executadas dentro do contexto da organização e o banco receberá constraints e políticas adicionais de isolamento.

## ADR-004 — Fiscal desacoplado

Integrações fiscais usarão `FiscalProvider`. O desenvolvimento começa com implementação simulada; produção depende de configuração e validação especializada.
