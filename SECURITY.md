# Segurança

## Reporte responsável

Não publique vulnerabilidades em issues abertas. Encaminhe o relato ao responsável privado pelo repositório, contendo impacto, reprodução e versão afetada.

## Controles do MVP

- Senhas Argon2id e bloqueio temporário após falhas.
- Sessões opacas revogáveis em cookie `HttpOnly` e `SameSite=Lax`.
- RBAC filtrado pela organização da sessão.
- Validação Zod estrita, CORS restritivo e headers Helmet.
- Rate limiting local no login.
- Auditoria de ações sensíveis e idempotência fiscal.

## Produção

Exigir TLS, cookies `Secure`, cofre de segredos, rate limiting distribuído, proxy confiável, varredura de dependências, monitoramento, rotação de credenciais e revisão independente. Nunca usar os usuários ou senhas fictícios do seed.
