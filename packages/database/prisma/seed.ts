import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

const permissionCodes = [
  'organization.read', 'organization.manage', 'branch.manage', 'user.manage',
  'role.manage', 'audit.read', 'dashboard.read', 'catalog.read', 'catalog.manage',
  'inventory.read', 'inventory.manage', 'purchases.manage', 'purchases.receive',
  'sales.read', 'sales.manage', 'sales.cancel', 'finance.read', 'finance.manage',
  'finance.settle', 'projects.manage', 'service_orders.manage',
  'service_orders.complete', 'quotes.manage', 'contracts.manage', 'fiscal.manage',
  'reports.read', 'cash.manage', 'deliveries.manage',
];

const permissionDescriptions: Record<string, string> = {
  'organization.read': 'Consultar empresa', 'organization.manage': 'Administrar empresa', 'branch.manage': 'Administrar filiais',
  'user.manage': 'Administrar usuários', 'role.manage': 'Administrar perfis e permissões', 'audit.read': 'Consultar auditoria',
  'dashboard.read': 'Consultar visão geral', 'catalog.read': 'Consultar cadastros', 'catalog.manage': 'Administrar cadastros',
  'inventory.read': 'Consultar estoque', 'inventory.manage': 'Administrar estoque', 'purchases.manage': 'Administrar compras',
  'purchases.receive': 'Receber compras', 'sales.read': 'Consultar vendas', 'sales.manage': 'Administrar vendas',
  'sales.cancel': 'Cancelar vendas', 'finance.read': 'Consultar financeiro', 'finance.manage': 'Administrar financeiro',
  'finance.settle': 'Liquidar títulos', 'projects.manage': 'Administrar projetos', 'service_orders.manage': 'Administrar ordens de serviço',
  'service_orders.complete': 'Concluir ordens de serviço', 'quotes.manage': 'Administrar orçamentos', 'contracts.manage': 'Administrar contratos',
  'fiscal.manage': 'Administrar documentos fiscais', 'reports.read': 'Consultar relatórios', 'cash.manage': 'Administrar caixas',
  'deliveries.manage': 'Administrar entregas',
};

async function main() {
  const organization = await prisma.organization.upsert({
    where: { document: '00000000000191' },
    update: { legalName: 'Flora Alan Comércio e Paisagismo Ltda. (DEMONSTRAÇÃO)', tradeName: 'Flora Alan Demonstração' },
    create: { legalName: 'Flora Alan Comércio e Paisagismo Ltda. (DEMONSTRAÇÃO)', tradeName: 'Flora Alan Demonstração', document: '00000000000191' },
  });
  const branch = await prisma.branch.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'MATRIZ' } },
    update: { name: 'Matriz de demonstração' }, create: { organizationId: organization.id, code: 'MATRIZ', name: 'Matriz de demonstração' },
  });
  const permissions = await Promise.all(permissionCodes.map((code) => prisma.permission.upsert({
    where: { code }, update: { description: permissionDescriptions[code] ?? code }, create: { code, description: permissionDescriptions[code] ?? code },
  })));
  const role = await prisma.role.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'ADMINISTRADOR' } },
    update: {}, create: { organizationId: organization.id, code: 'ADMINISTRADOR', name: 'Administrador', isSystem: true },
  });
  await Promise.all(permissions.map((permission) => prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
    update: {}, create: { roleId: role.id, permissionId: permission.id },
  })));
  const user = await prisma.user.upsert({
    where: { email: 'admin@alan.local' }, update: { name: 'Administrador de demonstração' },
    create: { name: 'Administrador de demonstração', email: 'admin@alan.local', passwordHash: await argon2.hash('Alan@123456') },
  });
  await prisma.organizationMembership.upsert({
    where: { organizationId_userId_branchId: { organizationId: organization.id, userId: user.id, branchId: branch.id } },
    update: {}, create: { organizationId: organization.id, branchId: branch.id, userId: user.id, isDefault: true },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } }, update: {}, create: { userId: user.id, roleId: role.id },
  });

  const viewerRole = await prisma.role.upsert({
    where: { organizationId_code: { organizationId: organization.id, code: 'VISUALIZADOR' } },
    update: {}, create: { organizationId: organization.id, code: 'VISUALIZADOR', name: 'Visualizador', isSystem: true },
  });
  const dashboardPermission = permissions.find(({ code }) => code === 'dashboard.read');
  if (!dashboardPermission) throw new Error('Permissão dashboard.read não encontrada no seed');
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: viewerRole.id, permissionId: dashboardPermission.id } },
    update: {}, create: { roleId: viewerRole.id, permissionId: dashboardPermission.id },
  });
  const viewer = await prisma.user.upsert({
    where: { email: 'viewer@alan.local' }, update: { name: 'Visualizador de demonstração' },
    create: { name: 'Visualizador de demonstração', email: 'viewer@alan.local', passwordHash: await argon2.hash('Viewer@123456') },
  });
  await prisma.organizationMembership.upsert({
    where: { organizationId_userId_branchId: { organizationId: organization.id, userId: viewer.id, branchId: branch.id } },
    update: {}, create: { organizationId: organization.id, branchId: branch.id, userId: viewer.id, isDefault: true },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: viewer.id, roleId: viewerRole.id } },
    update: {}, create: { userId: viewer.id, roleId: viewerRole.id },
  });
}

void main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
