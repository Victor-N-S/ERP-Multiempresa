# Diagrama de contexto

```mermaid
flowchart LR
  U["Usuários da floricultura"] --> W["ERP Alan Web"]
  W --> A["ERP Alan API"]
  A --> F["Provedor fiscal homologado"]
  A --> M["Adaptadores futuros de mensagens"]
  A --> O["Armazenamento de documentos"]
```

Usuários operam vendas, estoque, finanças e paisagismo pela web. Integrações externas são acessadas exclusivamente por adaptadores da API/worker.
