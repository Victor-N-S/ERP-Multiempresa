import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { PrismaService } from '../database/prisma.service';
import { batchDeleteSchema, compositionSchema, idSchema, partySchema, productSchema, serviceSchema, type BatchDeleteInput, type CompositionInput, type PartyInput, type ProductInput, type ServiceInput } from '../validation/schemas';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';

@ApiTags('Cadastros')
@Controller('catalog')
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermissions('catalog.read')
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('customers')
  customers(@Req() req: AuthenticatedRequest) { return this.prisma.customer.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, orderBy: { name: 'asc' } }); }

  @Post('customers')
  @RequirePermissions('catalog.manage')
  customer(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(partySchema)) body: PartyInput) {
    return this.prisma.customer.create({ data: { ...body, organizationId: req.auth!.organizationId } });
  }

  @Patch('customers/:id')
  @RequirePermissions('catalog.manage')
  updateCustomer(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(partySchema)) body: PartyInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.customer.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      const after = await tx.customer.update({ where: { id }, data: body });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Customer', entityId: id, before: { name: before.name, document: before.document }, after: { name: after.name, document: after.document }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Delete('customers')
  @RequirePermissions('catalog.manage')
  deleteCustomers(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) {
    return this.softDeleteCatalog(req, 'Customer', body.ids);
  }

  @Get('suppliers')
  suppliers(@Req() req: AuthenticatedRequest) { return this.prisma.supplier.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, orderBy: { name: 'asc' } }); }

  @Post('suppliers')
  @RequirePermissions('catalog.manage')
  supplier(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(partySchema)) body: PartyInput) {
    return this.prisma.supplier.create({ data: { ...body, organizationId: req.auth!.organizationId } });
  }

  @Patch('suppliers/:id')
  @RequirePermissions('catalog.manage')
  updateSupplier(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(partySchema)) body: PartyInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.supplier.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      const after = await tx.supplier.update({ where: { id }, data: body });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Supplier', entityId: id, before: { name: before.name, document: before.document }, after: { name: after.name, document: after.document }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Delete('suppliers')
  @RequirePermissions('catalog.manage')
  deleteSuppliers(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) {
    return this.softDeleteCatalog(req, 'Supplier', body.ids);
  }

  @Get('products')
  products(@Req() req: AuthenticatedRequest) { return this.prisma.product.findMany({ where: { organizationId: req.auth!.organizationId, deletedAt: null }, include: { category: true, compositions: { include: { items: true } } }, orderBy: { name: 'asc' } }); }

  @Post('products')
  @RequirePermissions('catalog.manage')
  product(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(productSchema)) body: ProductInput) {
    return this.prisma.product.create({ data: { ...body, organizationId: req.auth!.organizationId } });
  }

  @Patch('products/:id')
  @RequirePermissions('catalog.manage')
  updateProduct(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(productSchema)) body: ProductInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      const before = await tx.product.findFirstOrThrow({ where: { id, organizationId, deletedAt: null } });
      const after = await tx.product.update({ where: { id }, data: body });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Product', entityId: id, before: { sku: before.sku, name: before.name, salePrice: before.salePrice.toString() }, after: { sku: after.sku, name: after.name, salePrice: after.salePrice.toString() }, sessionId: req.auth!.sessionId } });
      return after;
    });
  }

  @Delete('products')
  @RequirePermissions('catalog.manage')
  deleteProducts(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(batchDeleteSchema)) body: BatchDeleteInput) {
    return this.softDeleteCatalog(req, 'Product', body.ids);
  }

  @Post('products/:id/compositions')
  @RequirePermissions('catalog.manage')
  composition(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) id: string, @Body(new ZodValidationPipe(compositionSchema)) body: CompositionInput) {
    return this.prisma.$transaction(async (tx) => {
      await tx.product.findFirstOrThrow({ where: { id, organizationId: req.auth!.organizationId, kind: 'COMPOSITE' } });
      await tx.productComposition.updateMany({ where: { productId: id, active: true }, data: { active: false } });
      return tx.productComposition.create({ data: { productId: id, version: body.version, laborMinutes: body.laborMinutes ?? 0, items: { create: body.items } }, include: { items: true } });
    });
  }

  @Get('services')
  services(@Req() req: AuthenticatedRequest) { return this.prisma.serviceCatalog.findMany({ where: { organizationId: req.auth!.organizationId }, orderBy: { name: 'asc' } }); }

  @Post('services')
  @RequirePermissions('catalog.manage')
  service(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(serviceSchema)) body: ServiceInput) {
    return this.prisma.serviceCatalog.create({ data: { ...body, organizationId: req.auth!.organizationId } });
  }

  private async softDeleteCatalog(req: AuthenticatedRequest, entity: 'Customer' | 'Supplier' | 'Product', ids: string[]) {
    const organizationId = req.auth!.organizationId;
    const where = { organizationId, id: { in: [...new Set(ids)] }, deletedAt: null };
    return this.prisma.$transaction(async (tx) => {
      const existing = entity === 'Customer' ? await tx.customer.findMany({ where, select: { id: true } })
        : entity === 'Supplier' ? await tx.supplier.findMany({ where, select: { id: true } })
          : await tx.product.findMany({ where, select: { id: true } });
      const selectedIds = existing.map(({ id }) => id);
      if (selectedIds.length === 0) return { deleted: 0 };
      const scoped = { organizationId, id: { in: selectedIds }, deletedAt: null };
      if (entity === 'Customer') await tx.customer.updateMany({ where: scoped, data: { deletedAt: new Date(), status: 'INACTIVE' } });
      else if (entity === 'Supplier') await tx.supplier.updateMany({ where: scoped, data: { deletedAt: new Date(), status: 'INACTIVE' } });
      else await tx.product.updateMany({ where: scoped, data: { deletedAt: new Date(), status: 'INACTIVE' } });
      await tx.auditLog.createMany({ data: selectedIds.map((entityId) => ({ organizationId, actorUserId: req.auth!.userId, action: 'DELETE', entity, entityId, sessionId: req.auth!.sessionId })) });
      return { deleted: selectedIds.length };
    });
  }
}
