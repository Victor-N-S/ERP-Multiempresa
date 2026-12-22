# Limitações conhecidas

- Docker Desktop, PostgreSQL 17, Redis 7 e MinIO foram executados e validados localmente em 2026-08-01; isso não substitui uma infraestrutura de produção gerenciada.
- A integração fiscal real não está configurada e não deve ser ativada sem homologação.
- Dados e credenciais do `.env.example` são exclusivamente fictícios.
- A migração inicial e o seed foram executados contra PostgreSQL real local; restauração de backup e migrações futuras ainda precisam de ensaio periódico.
- A interface web cobre login, dashboard, listagens e cadastros essenciais; operações avançadas e em massa continuam disponíveis principalmente pela API/OpenAPI.
- Integrações externas, PDF/XLSX, roteirização, mensageria e emissão fiscal real permanecem adaptadores/configurações pendentes.
- A validação Zod cobre os corpos mutáveis do MVP; filtros de relatórios e uploads futuros exigirão validações específicas quando forem ampliados.
- O rate limiting local é mantido em memória; produção deve usar armazenamento distribuído no Redis, além de cofre de segredos, TLS no proxy, monitoramento centralizado e homologação fiscal.
