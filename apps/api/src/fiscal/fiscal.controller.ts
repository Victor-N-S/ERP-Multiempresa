import { Body, ConflictException, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { createHash } from 'node:crypto';
import { CAMACARI_BA_FISCAL_PROFILE, validateCamacariFiscalPayload } from './camacari-profile';
import { AuthenticatedRequest, SessionGuard } from '../auth/session.guard';
import { PermissionGuard, RequirePermissions } from '../auth/permissions';
import { PrismaService } from '../database/prisma.service';
import { fiscalIssueSchema, type FiscalIssueInput } from '../validation/schemas';
import { ZodValidationPipe } from '../validation/zod-validation.pipe';

@ApiTags('Fiscal')
@Controller('fiscal')
@UseGuards(SessionGuard, PermissionGuard)
@RequirePermissions('fiscal.manage')
export class FiscalController {
  constructor(private readonly prisma: PrismaService) {}
  @Get('profile')
  profile() { return CAMACARI_BA_FISCAL_PROFILE; }

  @Post('validate')
  validate(@Body(new ZodValidationPipe(fiscalIssueSchema)) body: FiscalIssueInput) {
    return validateCamacariFiscalPayload(body.documentType, body.payload);
  }

  @Post('documents')
  issue(@Req() req: AuthenticatedRequest, @Body(new ZodValidationPipe(fiscalIssueSchema)) body: FiscalIssueInput) {
    const organizationId = req.auth!.organizationId;
    return this.prisma.$transaction(async (tx) => {
      await tx.branch.findFirstOrThrow({ where: { id: body.branchId, organizationId } });
      const existing = await tx.idempotencyKey.findUnique({ where: { organizationId_scope_key: { organizationId, scope: 'FISCAL_ISSUE', key: body.idempotencyKey } } });
      if (existing) throw new ConflictException('Solicitação fiscal duplicada');
      const validation = validateCamacariFiscalPayload(body.documentType, body.payload);
      const requestData = { ...body.payload, fiscalContext: { municipality: CAMACARI_BA_FISCAL_PROFILE.municipality, authority: CAMACARI_BA_FISCAL_PROFILE.documents[body.documentType].authority, environment: 'HOMOLOGATION', validation } };
      const document = await tx.fiscalDocument.create({ data: { organizationId, branchId: body.branchId, originType: body.originType, originId: body.originId, documentType: body.documentType, environment: 'HOMOLOGATION', status: 'QUEUED', requestData, events: { create: { type: 'QUEUED', status: validation.valid ? 'SUCCESS' : 'PENDING_CONFIGURATION', payload: { errors: validation.errors } } } } });
      await tx.idempotencyKey.create({ data: { organizationId, scope: 'FISCAL_ISSUE', key: body.idempotencyKey, requestHash: createHash('sha256').update(JSON.stringify(body.payload)).digest('hex'), response: { documentId: document.id }, expiresAt: new Date(Date.now() + 86_400_000) } });
      return document;
    });
  }
}
