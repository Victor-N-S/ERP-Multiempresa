import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import argon2 from 'argon2';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { type AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PrismaService } from '../database/prisma.service';
import {
  branchSchema, companySchema, idSchema, organizationUpdateSchema, roleAssignmentSchema, roleSchema, userSchema,
  type BranchInput, type CompanyInput, type OrganizationUpdateInput, type RoleAssignmentInput, type RoleInput, type UserInput,
} from '../validation/schemas';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';

@ApiTags('Administração')
@Controller('administration')
@UseGuards(SessionGuard, PermissionGuard)
export class AdministrationController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('companies')
  @RequirePermissions('organization.manage')
  createCompany(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(companySchema)) body: CompanyInput) {
    return this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({ data: { legalName: body.legalName, tradeName: body.tradeName, document: body.document } });
      const branch = await tx.branch.create({ data: { organizationId: organization.id, code: body.branchCode, name: body.branchName } });
      const role = await tx.role.create({ data: { organizationId: organization.id, code: 'ADMINISTRADOR', name: 'Administrador', isSystem: true } });
      const permissions = await tx.permission.findMany();
      await tx.rolePermission.createMany({ data: permissions.map(({ id }) => ({ roleId: role.id, permissionId: id })) });
      await tx.organizationMembership.updateMany({ where: { userId: req.auth!.userId }, data: { isDefault: false } });
      await tx.organizationMembership.create({ data: { organizationId: organization.id, branchId: branch.id, userId: req.auth!.userId, isDefault: true } });
      await tx.userRole.create({ data: { userId: req.auth!.userId, roleId: role.id } });
      await tx.auditLog.create({ data: { organizationId: organization.id, actorUserId: req.auth!.userId, action: 'CREATE', entity: 'Organization', entityId: organization.id, after: { legalName: organization.legalName, document: organization.document }, sessionId: req.auth!.sessionId } });
      return { organization, branch };
    });
  }

  @Patch('organization')
  @RequirePermissions('organization.manage')
  async updateOrganization(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(organizationUpdateSchema)) body: OrganizationUpdateInput) {
    const before = await this.prisma.organization.findUniqueOrThrow({ where: { id: req.auth!.organizationId } });
    const after = await this.prisma.organization.update({ where: { id: before.id }, data: body });
    await this.prisma.auditLog.create({ data: { organizationId: before.id, actorUserId: req.auth!.userId, action: 'UPDATE', entity: 'Organization', entityId: before.id, before: { legalName: before.legalName, tradeName: before.tradeName }, after: { legalName: after.legalName, tradeName: after.tradeName }, sessionId: req.auth!.sessionId } });
    return after;
  }

  @Post('branches')
  @RequirePermissions('branch.manage')
  branch(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(branchSchema)) body: BranchInput) {
    return this.prisma.branch.create({ data: { ...body, organizationId: req.auth!.organizationId } });
  }

  @Get('permissions')
  @RequirePermissions('role.manage')
  permissions() { return this.prisma.permission.findMany({ orderBy: { code: 'asc' } }); }

  @Get('roles')
  @RequirePermissions('role.manage')
  roles(@Req() req: AuthenticatedRequest) { return this.prisma.role.findMany({ where: { organizationId: req.auth!.organizationId }, include: { permissions: { include: { permission: true } } }, orderBy: { name: 'asc' } }); }

  @Post('roles')
  @RequirePermissions('role.manage')
  role(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(roleSchema)) body: RoleInput) {
    return this.prisma.$transaction(async (tx) => {
      const permissions = await tx.permission.findMany({ where: { code: { in: [...new Set(body.permissions)] } } });
      if (permissions.length !== new Set(body.permissions).size) throw new BadRequestException('Permissão inexistente');
      return tx.role.create({ data: { organizationId: req.auth!.organizationId, code: body.code, name: body.name, permissions: { create: permissions.map(({ id }) => ({ permissionId: id })) } }, include: { permissions: { include: { permission: true } } } });
    });
  }

  @Get('users')
  @RequirePermissions('user.manage')
  users(@Req() req: AuthenticatedRequest) {
    return this.prisma.user.findMany({ where: { memberships: { some: { organizationId: req.auth!.organizationId } } }, select: { id: true, name: true, email: true, status: true, memberships: { where: { organizationId: req.auth!.organizationId }, include: { branch: true } }, userRoles: { where: { role: { organizationId: req.auth!.organizationId } }, include: { role: true } } }, orderBy: { name: 'asc' } });
  }

  @Post('users')
  @RequirePermissions('user.manage')
  user(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(userSchema)) body: UserInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.branch.findFirstOrThrow({ where: { id: body.branchId, organizationId } });
      await tx.role.findFirstOrThrow({ where: { id: body.roleId, organizationId } });
      const user = await tx.user.create({ data: { name: body.name, email: body.email, passwordHash: await argon2.hash(body.password) } });
      await tx.organizationMembership.create({ data: { organizationId, branchId: body.branchId, userId: user.id, isDefault: true } });
      await tx.userRole.create({ data: { userId: user.id, roleId: body.roleId } });
      await tx.auditLog.create({ data: { organizationId, actorUserId: req.auth!.userId, action: 'CREATE', entity: 'User', entityId: user.id, after: { name: user.name, email: user.email }, sessionId: req.auth!.sessionId } });
      return { id: user.id, name: user.name, email: user.email, status: user.status };
    });
  }

  @Post('users/:id/roles')
  @RequirePermissions('role.manage')
  assignRole(@Req() req: AuthenticatedRequest, @Param('id', new ZodValidationPipe(idSchema)) userId: string, @Body(new ZodValidationPipe(roleAssignmentSchema)) body: RoleAssignmentInput) {
    return this.prisma.$transaction(async (tx) => {
      const organizationId = req.auth!.organizationId;
      await tx.organizationMembership.findFirstOrThrow({ where: { userId, organizationId } });
      await tx.role.findFirstOrThrow({ where: { id: body.roleId, organizationId } });
      return tx.userRole.upsert({ where: { userId_roleId: { userId, roleId: body.roleId } }, update: {}, create: { userId, roleId: body.roleId } });
    });
  }

  @Get('audit')
  @RequirePermissions('audit.read')
  audit(@Req() req: AuthenticatedRequest) { return this.prisma.auditLog.findMany({ where: { organizationId: req.auth!.organizationId }, orderBy: { createdAt: 'desc' }, take: 500 }); }
}
