/** Máscaras de digitação. Cada função recebe o texto do campo e devolve o texto formatado. */
(function (raiz) {
  'use strict';

  const somenteDigitos = (texto, limite) => texto.replace(/\D/g, '').slice(0, limite);

  function cpf(texto) {
    return somenteDigitos(texto, 11)
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2');
  }

  function cep(texto) {
    return somenteDigitos(texto, 8).replace(/^(\d{5})(\d)/, '$1-$2');
  }

  function rg(texto) {
    return somenteDigitos(texto, 9);
  }

  /** Aceita fixo (10 dígitos) e celular (11 dígitos). */
  function telefone(texto) {
    const digitos = somenteDigitos(texto, 11);
    const prefixo = digitos.length === 11 ? 5 : 4;
    if (digitos.length <= 2) return digitos;
    const numero = digitos.slice(2);
    const final = numero.slice(prefixo);
    return `(${digitos.slice(0, 2)}) ${numero.slice(0, prefixo)}${final ? `-${final}` : ''}`;
  }

  const api = { cpf, cep, rg, telefone };
  raiz.Ellos = Object.assign(raiz.Ellos || {}, { mascaras: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
