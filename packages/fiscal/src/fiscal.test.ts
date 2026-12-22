import { describe, expect, it } from 'vitest';
import { MockFiscalProvider } from './index.js';

describe('MockFiscalProvider', () => {
  it('autoriza somente em homologação', async () => {
    const provider = new MockFiscalProvider();
    const result = await provider.issue({ id: 'doc-1', documentType: 'NFE', environment: 'HOMOLOGATION', payload: {} });
    expect(result.status).toBe('AUTHORIZED');
  });
});
