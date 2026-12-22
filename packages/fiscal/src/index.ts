import { createHash } from 'node:crypto';

export type SupportedFiscalDocument = 'NFE' | 'NFCE' | 'NFSE';

export const CAMACARI_BA_FISCAL_PROFILE = {
  municipality: { name: 'Camaçari', state: 'BA', ibgeCode: '2905701' },
  timezone: 'America/Bahia',
  consumerReceipt: 'NFCE',
  documents: {
    NFE: { model: '55', authority: 'SEFAZ-BA', scope: 'MERCADORIAS' },
    NFCE: { model: '65', authority: 'SEFAZ-BA', scope: 'CONSUMIDOR_FINAL' },
    NFSE: { model: 'NFS-e padrão nacional', authority: 'Município de Camaçari / ADN', scope: 'SERVICOS' },
  },
  transition2026: { ibsCbsRequired: true, nationalNfseLayout: true },
  sources: [
    'https://sefaz.camacari.ba.gov.br/portal-nfse-sefaz-camacari/',
    'https://sefaz.camacari.ba.gov.br/codigo-tributario/',
    'https://sefaz.camacari.ba.gov.br/sefaz-camacari-orienta-contribuintes-sobre-novo-padrao-da-nfs-e-a-partir-de-2026/',
    'https://www.nfe.fazenda.gov.br/PORTAl/listaConteudo.aspx?tipoConteudo=ndIjl+iEFdE=',
    'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual',
  ],
} as const;

const requiredByDocument: Record<SupportedFiscalDocument, string[]> = {
  NFE: ['emitente.cnpj', 'emitente.inscricaoEstadual', 'emitente.regimeTributario', 'itens'],
  NFCE: ['emitente.cnpj', 'emitente.inscricaoEstadual', 'emitente.regimeTributario', 'itens'],
  NFSE: ['prestador.cnpj', 'prestador.inscricaoMunicipal', 'servico.codigoLista', 'servico.municipioIncidencia', 'servico.valor'],
};

function readPayload(payload: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, payload);
}

export function validateCamacariFiscalPayload(documentType: SupportedFiscalDocument, payload: Record<string, unknown>) {
  const errors = requiredByDocument[documentType].filter((field) => {
    const value = readPayload(payload, field);
    return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
  }).map((field) => `Campo fiscal obrigatório ausente: ${field}`);
  const warnings = ['Alíquotas não são inferidas apenas pelo município: valide regime tributário, CNAE, NCM/NBS, CFOP, CST/CSOSN, destino e benefícios fiscais.'];
  if (documentType === 'NFCE') warnings.push('A autorização real exige certificado digital e CSC válidos da SEFAZ-BA.');
  if (documentType === 'NFSE') warnings.push('O código especial 009901 só pode ser usado nas hipóteses oficiais de não incidência definidas por Camaçari.');
  return { valid: errors.length === 0, errors, warnings, profile: CAMACARI_BA_FISCAL_PROFILE };
}

export type FiscalRequest = { id: string; documentType: string; environment: 'HOMOLOGATION' | 'PRODUCTION'; payload: Record<string, unknown> };
export type FiscalResult = { providerReference: string; status: 'AUTHORIZED' | 'REJECTED'; protocol?: string; message: string };

export interface FiscalProvider {
  issue(request: FiscalRequest): Promise<FiscalResult>;
  cancel(providerReference: string, reason: string): Promise<FiscalResult>;
}

export class MockFiscalProvider implements FiscalProvider {
  issue(request: FiscalRequest): Promise<FiscalResult> {
    if (request.environment === 'PRODUCTION') return Promise.resolve({ providerReference: request.id, status: 'REJECTED', message: 'Provedor simulado não opera em produção' });
    const reference = createHash('sha256').update(request.id).digest('hex').slice(0, 32);
    return Promise.resolve({ providerReference: reference, status: 'AUTHORIZED', protocol: `MOCK-${reference.slice(0, 12)}`, message: 'Autorização simulada em homologação' });
  }
  cancel(providerReference: string): Promise<FiscalResult> { return Promise.resolve({ providerReference, status: 'AUTHORIZED', message: 'Cancelamento simulado' }); }
}
