// Cópia gerada de assets/js/regras-cadastro.js. Não edite aqui: edite o original e rode "npm run sincronizar".
/**
 * Regras do cadastro completo, por perfil.
 * Usadas no navegador e repetidas no servidor (Apps Script), que nunca confia no que chega.
 */
(function (raiz) {
  'use strict';

  if (typeof module !== 'undefined') require('./validadores.js');

  const OBRIGATORIOS = {
    contratada: ['nomeCompleto', 'email', 'cpf', 'dataNascimento', 'telefone', 'cep',
      'razaoSocial', 'cargo', 'funcao', 'tipoRegistro', 'numeroRegistro'],
    contratante: ['nomeCompleto', 'email', 'cpf', 'dataNascimento', 'telefone', 'cep',
      'cargo', 'funcao', 'tipoRegistro', 'numeroRegistro'],
  };

  const OPCIONAIS = {
    contratada: ['rg', 'numero', 'endereco', 'endereco_complemento', 'telefoneEmpresa', 'cepEmpresa',
      'numeroEmpresa', 'enderecoEmpresaCompleto', 'complementoEmpresa', 'matricula', 'outroRegistro', 'contrato'],
    contratante: ['rg', 'numero', 'endereco', 'endereco_complemento', 'secretaria', 'matricula',
      'outroRegistro', 'contrato'],
  };

  const TIPOS_DE_REGISTRO = ['CREA', 'CAU', 'CRC', 'OAB', 'OUTRO'];
  const ATIVIDADES = ['calculo', 'diario', 'leitura'];
  const TAMANHO_MAXIMO = 300;

  const texto = (valor) => (typeof valor === 'string' ? valor : '');

  /** Mantém só os campos que o perfil tem, descartando qualquer outro que tenha sido enviado. */
  function limparDados(perfil, dados) {
    const limpos = {};
    OBRIGATORIOS[perfil].concat(OPCIONAIS[perfil]).forEach((nome) => { limpos[nome] = texto(dados[nome]); });
    limpos.rtPrincipal = texto(dados.rtPrincipal);
    if (perfil === 'contratada') {
      limpos.atividades = Array.isArray(dados.atividades) ? dados.atividades.filter((a) => typeof a === 'string') : [];
    }
    return limpos;
  }

  /** Confere um cadastro já limpo. Devolve { campo: mensagem } apenas com os erros. */
  function validarCadastro(perfil, dados) {
    if (!OBRIGATORIOS[perfil]) return { perfil: 'Perfil inválido' };
    const { validarCampo } = raiz.Ellos.validadores;
    const erros = {};

    OBRIGATORIOS[perfil].concat(OPCIONAIS[perfil]).forEach((nome) => {
      const valor = texto(dados[nome]);
      const obrigatorio = OBRIGATORIOS[perfil].includes(nome)
        || (nome === 'outroRegistro' && dados.tipoRegistro === 'OUTRO');
      const mensagem = valor.length > TAMANHO_MAXIMO
        ? `Use no máximo ${TAMANHO_MAXIMO} caracteres`
        : validarCampo(nome, valor, obrigatorio);
      if (mensagem) erros[nome] = mensagem;
    });

    if (dados.tipoRegistro && !TIPOS_DE_REGISTRO.includes(dados.tipoRegistro)) {
      erros.tipoRegistro = 'Tipo de registro inválido';
    }
    if (!['sim', 'nao'].includes(dados.rtPrincipal)) erros.rtPrincipal = 'Selecione uma opção';
    if (perfil === 'contratada') {
      const atividades = dados.atividades || [];
      if (atividades.length === 0 || !atividades.every((a) => ATIVIDADES.includes(a))) {
        erros.atividades = 'Selecione pelo menos uma atividade';
      }
    }
    return erros;
  }

  const api = { OBRIGATORIOS, limparDados, validarCadastro };
  raiz.Ellos = Object.assign(raiz.Ellos || {}, { regras: api });
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
