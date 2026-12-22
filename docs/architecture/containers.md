# Diagrama de containers

```mermaid
flowchart TB
  WEB["Next.js Web :3000"] --> API["NestJS API :3001"]
  API --> PG[("PostgreSQL :5432")]
  API --> R[("Redis :6379")]
  API --> S3[("MinIO/S3 :9000")]
  R --> WORKER["BullMQ Worker"]
  WORKER --> PG
  WORKER --> S3
  WORKER --> EXT["Provedores externos"]
```
