# Perfil fiscal — Camaçari/BA

O ERP está parametrizado para o município de Camaçari/BA (código IBGE `2905701`) e permanece em **homologação**. Não existe uma alíquota única que possa ser aplicada com segurança a todas as operações.

## Documentos

- Mercadorias: NF-e modelo 55, autorizada pela SEFAZ-BA.
- Venda ao consumidor: NFC-e modelo 65, tratada no sistema como o cupom fiscal eletrônico, autorizada pela SEFAZ-BA.
- Serviços: NFS-e de Camaçari integrada ao padrão nacional/ADN em 2026.

## Dados necessários antes da produção

Devem ser validados com a contabilidade: CRT/regime tributário, CNAE, inscrição estadual e municipal, NCM, CEST, CFOP, origem, CST/CSOSN, NBS/item da lista de serviços, local de incidência do ISS, retenções, benefícios, regras de destino e campos IBS/CBS de 2026. Certificado digital e CSC devem ser mantidos em cofre de segredos, nunca no banco em texto aberto.

O código de serviço especial `009901` não é um valor padrão: conforme a IN 002/2026 de Camaçari, ele se restringe às hipóteses de não incidência. Serviços de construção dos itens 7.02, 7.03 e 7.05 possuem regras próprias de dedução e campos específicos no Decreto 8.299/2026.

## Fontes oficiais

- Portal NFS-e da SEFAZ Camaçari: https://sefaz.camacari.ba.gov.br/portal-nfse-sefaz-camacari/
- Código Tributário Municipal consolidado: https://sefaz.camacari.ba.gov.br/codigo-tributario/
- Padrão NFS-e adotado em 2026: https://sefaz.camacari.ba.gov.br/sefaz-camacari-orienta-contribuintes-sobre-novo-padrao-da-nfs-e-a-partir-de-2026/
- IN 002/2026: https://sefaz.camacari.ba.gov.br/legislacao/instrucao-normativa-no-002-2026-de-23-de-fevereiro-de-2026/
- Decreto 8.299/2026: https://sefaz.camacari.ba.gov.br/wp-content/uploads/2026/03/DECRETO-8299-2026.pdf
- MOC NF-e/NFC-e: https://www.nfe.fazenda.gov.br/PORTAl/listaConteudo.aspx?tipoConteudo=ndIjl+iEFdE=
- Documentação técnica nacional da NFS-e: https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual

## Comportamento da API

`GET /api/v1/fiscal/profile` expõe o perfil municipal e as autoridades competentes. `POST /api/v1/fiscal/validate` verifica a presença dos campos essenciais. A emissão registra o contexto de Camaçari/BA e seus avisos, mas o provedor simulado continua impedido de operar em produção até a homologação, as credenciais e a parametrização tributária real serem concluídas.
