import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { SessionGuard } from './auth/session.guard';
import { PermissionGuard } from './auth/permissions';
import { PrismaService } from './database/prisma.service';
import { HealthController } from './health.controller';
import { OrganizationController } from './organization/organization.controller';
import { CatalogController } from './catalog/catalog.controller';
import { InventoryController } from './inventory/inventory.controller';
import { InventoryService } from './inventory/inventory.service';
import { OperationsController } from './operations/operations.controller';
import { FiscalController } from './fiscal/fiscal.controller';
import { ReportsController } from './reports/reports.controller';
import { AdministrationController } from './organization/administration.controller';

@Module({
  controllers: [HealthController, AuthController, OrganizationController, AdministrationController, CatalogController, InventoryController, OperationsController, FiscalController, ReportsController],
  providers: [PrismaService, AuthService, SessionGuard, PermissionGuard, InventoryService],
})
export class AppModule {}
