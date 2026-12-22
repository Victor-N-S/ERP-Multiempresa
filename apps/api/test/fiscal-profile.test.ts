import { describe, expect, it } from 'vitest';
import { CAMACARI_BA_FISCAL_PROFILE, validateCamacariFiscalPayload } from '../src/fiscal/camacari-profile';

describe('perfil fiscal de Camaçari/BA', () => {
  it('direciona mercadorias, consumidor e serviços às autoridades corretas', () => {
    expect(CAMACARI_BA_FISCAL_PROFILE.municipality.ibgeCode).toBe('2905701');
    expect(CAMACARI_BA_FISCAL_PROFILE.documents.NFE.authority).toBe('SEFAZ-BA');
    expect(CAMACARI_BA_FISCAL_PROFILE.documents.NFCE.model).toBe('65');
    expect(CAMACARI_BA_FISCAL_PROFILE.documents.NFSE.authority).toContain('Camaçari');
  });

  it('não considera uma NFS-e válida sem os dados tributários essenciais', () => {
    const result = validateCamacariFiscalPayload('NFSE', { prestador: { cnpj: '00000000000000' } });
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Campo fiscal obrigatório ausente: prestador.inscricaoMunicipal');
    expect(result.warnings.some((warning) => warning.includes('009901'))).toBe(true);
  });
});
