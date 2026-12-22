// Cópia gerada de assets/js/validadores.js. Não edite aqui: edite o original e rode "npm run sincronizar".
/**
 * Regras de validação dos formulários de cadastro.
 * Funções puras: não acessam a página e por isso podem ser testadas isoladamente.
 */
(function (raiz) {
  'use strict';

  const IDADE_MINIMA = 16;
  const IDADE_MAXIMA = 100;

  const MENSAGENS_OBRIGATORIO = {
    nomeCompleto: 'Nome completo é obrigatório',
    email: 'E-mail é obrigatório',
    cpf: 'CPF é obrigatório',
    cep: 'CEP é obrigatório',
    dataNascimento: 'Data de nascimento é obrigatória',
    telefone: 'Telefone é obrigatório',
    outroRegistro: 'Informe o tipo de registro',
  };

  function cpfValido(cpf) {
    const digitos = cpf.replace(/\D/g, '');
    if (digitos.length !== 11 || /^(\d)\1{10}$/.test(digitos)) return false;

    const digitoVerificador = (tamanho) => {
      let soma = 0;
      for (let i = 0; i < tamanho; i++) soma += Number(digitos[i]) * (tamanho + 1 - i);
      const resto = 11 - (soma % 11);
      return resto > 9 ? 0 : resto;
    };

    return digitoVerificador(9) === Number(digitos[9])
      && digitoVerificador(10) === Number(digitos[10]);
  }

  /** Idade em anos completos a partir de uma data no formato AAAA-MM-DD. */
  function calcularIdade(dataIso, hoje = new Date()) {
    const [ano, mes, dia] = dataIso.split('-').map(Number);
    const mesAtual = hoje.getMonth() + 1;
    const jaFezAniversario = mesAtual > mes || (mesAtual === mes && hoje.getDate() >= dia);
    return hoje.getFullYear() - ano - (jaFezAniversario ? 0 : 1);
  }

  function validarCep(valor) {
    return /^\d{5}-\d{3}$/.test(valor) ? '' : 'CEP inválido. Use: 00000-000';
  }

  function validarTelefone(valor) {
    return /^\(\d{2}\)\s\d{4,5}-\d{4}$/.test(valor)
      ? '' : 'Formato inválido. Use: (99) 91234-5678';
  }

  const REGRAS_DE_FORMATO = {
    nomeCompleto(valor) {
      if (valor.length < 3) return 'Nome deve ter pelo menos 3 caracteres';
      // Aceita apóstrofo e hífen: D'Ávila, Sá-Carneiro.
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ'’\-\s]+$/.test(valor)) return 'Nome deve conter apenas letras e espaços';
      return '';
    },
    email: (valor) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor) ? '' : 'E-mail inválido'),
    cpf: (valor) => (cpfValido(valor) ? '' : 'CPF inválido'),
    cep: validarCep,
    cepEmpresa: validarCep,
    telefone: validarTelefone,
    telefoneEmpresa: validarTelefone,
    dataNascimento(valor) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return 'Data inválida';
      const idade = calcularIdade(valor);
      return idade < IDADE_MINIMA || idade > IDADE_MAXIMA
        ? `Idade deve estar entre ${IDADE_MINIMA} e ${IDADE_MAXIMA} anos` : '';
    },
  };

  /**
   * Valida um campo e devolve a mensagem de erro, ou texto vazio se estiver correto.
   * Campo opcional só é verificado quando preenchido.
   */
  function validarCampo(nome, valorBruto, obrigatorio) {
    const valor = valorBruto.trim();
    if (!valor) {
      return obrigatorio ? MENSAGENS_OBRIGATORIO[nome] || 'Este campo é obrigatório' : '';
    }
    const regra = REGRAS_DE_FORMATO[nome];
    return regra ? regra(valor) : '';
  }

  const api = { cpfValido, calcularIdade, validarCampo };
  raiz.Ellos = Object.assign(raiz.Ellos || {}, { validadores: api });
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
