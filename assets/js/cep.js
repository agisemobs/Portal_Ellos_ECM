/** Consulta de endereço por CEP no serviço público ViaCEP. */
(function (raiz) {
  'use strict';

  const TEMPO_LIMITE_MS = 8000;

  function formatarEndereco({ logradouro, bairro, localidade, uf }) {
    const cidade = [localidade, uf].filter(Boolean).join(' - ');
    // Cidades com CEP único não têm logradouro nem bairro.
    return [logradouro, bairro, cidade].filter(Boolean).join(', ').toUpperCase();
  }

  /**
   * @returns {Promise<string|null>} endereço formatado, ou null se o CEP não existir.
   * Lança erro quando o serviço não responde.
   */
  async function buscarEndereco(cep) {
    const controle = new AbortController();
    const temporizador = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
    try {
      const resposta = await fetch(`https://viacep.com.br/ws/${cep.replace(/\D/g, '')}/json/`, {
        signal: controle.signal,
      });
      if (!resposta.ok) throw new Error(`ViaCEP respondeu ${resposta.status}`);
      const dados = await resposta.json();
      return dados.erro ? null : formatarEndereco(dados);
    } finally {
      clearTimeout(temporizador);
    }
  }

  const api = { buscarEndereco, formatarEndereco };
  raiz.Ellos = Object.assign(raiz.Ellos || {}, { cep: api });
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
