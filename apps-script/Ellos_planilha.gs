// Cópia gerada de assets/js/planilha.js. Não edite aqui: edite o original e rode "npm run sincronizar".
/**
 * Colunas do cadastro e geração do Excel (.xlsx).
 * Usado no navegador (exportação do painel) e no Apps Script (gravação na planilha).
 * A ordem e o nome das colunas são o contrato com a equipe que recebe os arquivos:
 * não altere sem combinar antes.
 */
(function (raiz) {
  'use strict';

  const NOME_DA_ABA = 'Cadastro de Usuário';
  const VAZIO = ' ';

  const ATIVIDADES = {
    calculo: 'LANÇAR/EDITAR MEMÓRIA DE CÁLCULO/MEDIÇÃO',
    diario: 'LANÇAR/EDITAR DIÁRIO DE OBRA',
    leitura: 'SOMENTE LEITURA E ACOMPANHAMENTO DE INFORMAÇÕES',
  };

  const texto = (valor) => (valor || '').trim().toUpperCase() || VAZIO;

  function dataBrasileira(dataIso) {
    return dataIso ? dataIso.split('-').reverse().join('/') : VAZIO;
  }

  function enderecoDaEmpresa(dados) {
    const numero = (dados.numeroEmpresa || '').trim();
    return texto([
      (dados.enderecoEmpresaCompleto || '').trim(),
      numero && `Nº ${numero}`,
      (dados.complementoEmpresa || '').trim(),
    ].filter(Boolean).join(', '));
  }

  function simOuNao(valor) {
    if (!valor) return VAZIO;
    return valor === 'sim' ? 'SIM' : 'NÃO';
  }

  /** Converte os dados do formulário em pares [coluna, valor]. */
  function montarLinha(dados) {
    return [
      ['Nome Completo', texto(dados.nomeCompleto)],
      ['E-mail', (dados.email || '').trim() || VAZIO],
      ['CPF', texto(dados.cpf)],
      ['RG', texto(dados.rg)],
      ['Data de Nascimento', dataBrasileira(dados.dataNascimento)],
      ['Telefone', texto(dados.telefone)],
      ['CEP', texto(dados.cep)],
      ['Endereço Residencial', texto(dados.endereco)],
      ['Número', texto(dados.numero)],
      ['Complemento', texto(dados.endereco_complemento)],
      ['Razão Social', texto(dados.razaoSocial)],
      ['Telefone da Empresa', texto(dados.telefoneEmpresa)],
      ['CEP da Empresa', texto(dados.cepEmpresa)],
      ['Endereço da Empresa', enderecoDaEmpresa(dados)],
      ['Cargo', texto(dados.cargo)],
      ['Função', texto(dados.funcao)],
      ['Matrícula', texto(dados.matricula)],
      ['Tipo de Registro', texto(dados.tipoRegistro === 'OUTRO' ? dados.outroRegistro : dados.tipoRegistro)],
      ['Número de Registro', texto(dados.numeroRegistro)],
      ['RT Principal / Ato de Designação', simOuNao(dados.rtPrincipal)],
      ['Atividades', (dados.atividades || []).map((a) => ATIVIDADES[a]).join('; ') || VAZIO],
      ['Número do Contrato', texto(dados.contrato)],
      ['Secretaria', texto(dados.secretaria)],
    ];
  }

  function nomeDoArquivo(prefixo = 'cadastro_usuario', agora = new Date()) {
    const dois = (n) => String(n).padStart(2, '0');
    const data = `${agora.getFullYear()}${dois(agora.getMonth() + 1)}${dois(agora.getDate())}`;
    return `${prefixo}_${data}_${dois(agora.getHours())}${dois(agora.getMinutes())}.xlsx`;
  }

  const COLUNAS = montarLinha({}).map(([coluna]) => coluna);

  /** Gera e baixa um .xlsx com uma linha por cadastro. Devolve o nome do arquivo. */
  function baixar(colunas, linhas, arquivo = nomeDoArquivo()) {
    const { utils, writeFile } = raiz.XLSX;
    const aba = utils.aoa_to_sheet([colunas, ...linhas]);

    aba['!cols'] = colunas.map((coluna) => ({ wch: Math.max(coluna.length, 20) }));
    colunas.forEach((_, coluna) => {
      aba[utils.encode_cell({ r: 0, c: coluna })].s = {
        font: { bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '2980B9' } },
        alignment: { horizontal: 'center', vertical: 'center' },
      };
    });

    const pasta = utils.book_new();
    utils.book_append_sheet(pasta, aba, NOME_DA_ABA);
    writeFile(pasta, arquivo);
    return arquivo;
  }

  const api = { COLUNAS, montarLinha, nomeDoArquivo, baixar };
  raiz.Ellos = Object.assign(raiz.Ellos || {}, { planilha: api });
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
