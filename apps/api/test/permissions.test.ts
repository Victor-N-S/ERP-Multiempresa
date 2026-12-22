import { describe, expect, it } from 'vitest';
import { hasAllPermissions } from '../src/auth/permissions';

describe('RBAC', () => {
  it('autoriza quando todas as permissões foram concedidas', () => {
    expect(hasAllPermissions(['catalog.read', 'catalog.manage'], ['catalog.manage'])).toBe(true);
  });

  it('nega quando falta uma permissão', () => {
    expect(hasAllPermissions(['catalog.read'], ['catalog.manage'])).toBe(false);
  });
});
