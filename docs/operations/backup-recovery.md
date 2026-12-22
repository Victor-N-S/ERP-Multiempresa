# Backup e recuperação

- Banco: backup diário criptografado, retenção sugerida de 35 dias.
- Objetos: versionamento e replicação conforme o provedor.
- Meta inicial sugerida: RPO de 24 horas e RTO de 8 horas, sujeita à aprovação do negócio.
- Testar restauração trimestralmente em ambiente isolado.
- Registrar hash, data, tamanho e resultado de cada backup/restauração.
- Nunca considerar um backup válido sem teste de restauração.

## Recuperação

1. Declarar incidente e impedir novas gravações.
2. Selecionar o último backup íntegro compatível.
3. Restaurar banco e objetos em ambiente isolado.
4. Executar migrações, verificações de integridade e testes críticos.
5. Autorizar retomada e registrar perda de dados dentro do RPO.
