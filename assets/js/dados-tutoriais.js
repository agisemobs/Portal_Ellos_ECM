/**
 * Catálogo de tutoriais. Para publicar um novo:
 *   1. coloque o PDF em documentos/contratada ou documentos/contratante
 *      (nome do arquivo sem acentos e sem espaços);
 *   2. acrescente um item abaixo;
 *   3. rode "npm test" para conferir se o arquivo, o tamanho e as informações batem.
 */
(function (raiz) {
  'use strict';

  const tutoriais = {
    contratada: [
      {
        assunto: 'Medição',
        itens: [
          { titulo: 'Lançamento de Medição', arquivo: 'lancamento-de-medicao.pdf', paginas: 16, bytes: 5932476 },
        ],
      },
      {
        assunto: 'Diário de obra',
        itens: [
          { titulo: 'Lançamento de Diário de Obra', arquivo: 'lancamento-de-diario-de-obra.pdf', paginas: 10, bytes: 5188143 },
        ],
      },
      {
        assunto: 'Assinaturas',
        itens: [
          { titulo: 'Assinaturas Digitais das ARTs', arquivo: 'assinaturas-digitais-art.pdf', paginas: 3, bytes: 385564 },
        ],
      },
    ],

    contratante: [
      {
        assunto: 'Primeiros passos',
        itens: [
          { titulo: 'Padronizar dados de Assinatura', arquivo: 'padronizar-dados-de-assinatura.pdf', paginas: 5, bytes: 487767, obrigatorio: true },
          { titulo: 'Pesquisa e Acesso às Etapas do Sistema', arquivo: 'pesquisa-e-acesso-as-etapas.pdf', paginas: 3, bytes: 456687 },
        ],
      },
      {
        assunto: 'Diário de obra',
        itens: [
          { titulo: 'Aprovação de Diário de Obra e Solicitação de Assinaturas', arquivo: 'aprovacao-de-diarios-e-assinaturas.pdf', paginas: 10, bytes: 5382652, nota: 'Versão de 2026' },
          { titulo: 'Aprovação de Diário de Obra e Solicitação de Assinaturas (Rev. 2)', arquivo: 'aprovacao-de-diarios-e-assinaturas-rev2-2024.pdf', paginas: 5, bytes: 846191, nota: 'Versão de 2024' },
        ],
      },
      {
        assunto: 'Medição',
        itens: [
          { titulo: 'Validação dos Documentos da Medição e Solicitação de Assinaturas', arquivo: 'validacao-dos-documentos-da-medicao.pdf', paginas: 5, bytes: 535762 },
          { titulo: 'Acompanhamento do Fluxo de Medição', arquivo: 'acompanhamento-do-fluxo-de-medicao.pdf', paginas: 4, bytes: 538987 },
          { titulo: 'Unificar Guia e Remat', arquivo: 'unificar-guia-e-remat.pdf', paginas: 6, bytes: 815315, nota: 'Contratos com mais de uma fonte de recurso' },
          { titulo: 'Download ZIP Completo dos Arquivos de Medição', arquivo: 'download-dos-arquivos-de-medicao.pdf', paginas: 2, bytes: 123042 },
        ],
      },
      {
        assunto: 'Assinaturas',
        itens: [
          { titulo: 'Verificar Justificativa de Recusa da Assinatura em Documentos', arquivo: 'justificativa-de-recusa-de-assinatura.pdf', paginas: 4, bytes: 402049 },
        ],
      },
    ],
  };

  raiz.Ellos = Object.assign(raiz.Ellos || {}, { tutoriais });
  if (typeof module !== 'undefined') module.exports = tutoriais;
})(globalThis);
