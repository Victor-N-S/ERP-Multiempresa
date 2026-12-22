ALTER TABLE "Sale" ADD COLUMN "deliveryDate" TIMESTAMP(3);
ALTER TABLE "AccountPayable" ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "AccountPayable_organizationId_deletedAt_idx" ON "AccountPayable"("organizationId", "deletedAt");

-- Consolida cada empresa em um único depósito operacional chamado Matriz.
-- Depósitos anteriores permanecem inativos para preservar compras e vendas históricas.
DO $$
DECLARE
  org RECORD;
  main_id UUID;
  conflicting_id UUID;
  old_stock RECORD;
  target_id UUID;
BEGIN
  FOR org IN SELECT DISTINCT "organizationId" FROM "Warehouse" LOOP
    SELECT id INTO main_id
    FROM "Warehouse"
    WHERE "organizationId" = org."organizationId"
    ORDER BY CASE WHEN code = 'MATRIZ' OR lower(name) = 'matriz' THEN 0 ELSE 1 END, id
    LIMIT 1;

    SELECT id INTO conflicting_id
    FROM "Warehouse"
    WHERE "organizationId" = org."organizationId" AND code = 'MATRIZ' AND id <> main_id
    LIMIT 1;

    IF conflicting_id IS NOT NULL THEN
      UPDATE "Warehouse" SET code = 'ARQUIVO-' || substring(conflicting_id::text, 1, 8) WHERE id = conflicting_id;
    END IF;

    UPDATE "Warehouse" SET code = 'MATRIZ', name = 'Matriz', status = 'ACTIVE' WHERE id = main_id;

    FOR old_stock IN
      SELECT si.*
      FROM "StockItem" si
      JOIN "Warehouse" w ON w.id = si."warehouseId"
      WHERE w."organizationId" = org."organizationId" AND w.id <> main_id AND si."deletedAt" IS NULL
    LOOP
      SELECT id INTO target_id
      FROM "StockItem"
      WHERE "warehouseId" = main_id AND "productId" = old_stock."productId"
      LIMIT 1;

      IF target_id IS NULL THEN
        UPDATE "StockItem" SET "warehouseId" = main_id WHERE id = old_stock.id;
      ELSE
        UPDATE "StockLot"
        SET code = left(code, 48) || '-' || substring(old_stock.id::text, 1, 8)
        WHERE "stockItemId" = old_stock.id;
        UPDATE "StockLot" SET "stockItemId" = target_id WHERE "stockItemId" = old_stock.id;
        UPDATE "StockMovement" SET "stockItemId" = target_id WHERE "stockItemId" = old_stock.id;
        UPDATE "StockReservation" SET "stockItemId" = target_id WHERE "stockItemId" = old_stock.id;
        UPDATE "StockItem"
        SET physical = physical + old_stock.physical,
            reserved = reserved + old_stock.reserved,
            "minimumStock" = greatest("minimumStock", old_stock."minimumStock"),
            "lowStockAlertEnabled" = "lowStockAlertEnabled" OR old_stock."lowStockAlertEnabled",
            version = version + 1,
            "deletedAt" = NULL
        WHERE id = target_id;
        UPDATE "StockItem"
        SET "deletedAt" = now(), "lowStockAlertEnabled" = false
        WHERE id = old_stock.id;
      END IF;
    END LOOP;

    UPDATE "Warehouse" SET status = 'INACTIVE' WHERE "organizationId" = org."organizationId" AND id <> main_id;
  END LOOP;
END $$;
