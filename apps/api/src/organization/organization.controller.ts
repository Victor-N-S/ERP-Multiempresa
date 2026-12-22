import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { PrismaService } from '../database/prisma.service';

@ApiTags('Organização')
@Controller('organization')
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermissions('organization.read')
export class OrganizationController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('current')
  current(@Req() req: AuthenticatedRequest) {
    return this.prisma.organization.findUniqueOrThrow({ where: { id: req.auth!.organizationId }, include: { branches: true } });
  }
}
