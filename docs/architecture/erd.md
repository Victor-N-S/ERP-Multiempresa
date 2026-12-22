# Diagrama entidade-relacionamento resumido

```mermaid
erDiagram
  ORGANIZATION ||--o{ BRANCH : possui
  ORGANIZATION ||--o{ ROLE : define
  USER ||--o{ ORGANIZATION_MEMBERSHIP : participa
  ROLE ||--o{ USER_ROLE : atribui
  ORGANIZATION ||--o{ CUSTOMER : atende
  ORGANIZATION ||--o{ PRODUCT : cataloga
  WAREHOUSE ||--o{ STOCK_ITEM : armazena
  PRODUCT ||--o{ STOCK_ITEM : saldo
  STOCK_ITEM ||--o{ STOCK_LOT : lotes
  PURCHASE_ORDER ||--o{ PURCHASE_ORDER_ITEM : itens
  SALE ||--o{ SALE_ITEM : itens
  SALE ||--o{ SALE_PAYMENT : pagamentos
  SALE ||--o{ DELIVERY : entregas
  CUSTOMER ||--o{ QUOTE : recebe
  CUSTOMER ||--o{ PROJECT : contrata
  PROJECT ||--o{ SERVICE_ORDER : executa
  SERVICE_ORDER ||--o{ SERVICE_ORDER_MATERIAL : consome
  FINANCIAL_ACCOUNT ||--o{ FINANCIAL_TRANSACTION : registra
  ORGANIZATION ||--o{ FISCAL_DOCUMENT : emite
  ORGANIZATION ||--o{ AUDIT_LOG : audita
```

O schema integral, constraints e índices estão em `packages/database/prisma/schema.prisma`.
