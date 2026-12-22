/** Comunicação com o backend (Google Apps Script). */
(function () {
  'use strict';

  // A primeira chamada do dia ao Apps Script pode levar alguns segundos.
  const TEMPO_LIMITE_MS = 30000;

  class ErroDaApi extends Error {
    constructor(mensagem, codigo, detalhes) {
      super(mensagem);
      this.codigo = codigo;
      this.detalhes = detalhes;
    }
  }

  /**
   * Envia { acao, ...dados } e devolve a resposta. Lança ErroDaApi com mensagem
   * pronta para mostrar ao usuário.
   */
  async function chamar(acao, dados = {}) {
    const endereco = window.Ellos.config.enderecoApi;
    if (!endereco) {
      throw new ErroDaApi('O envio ainda não foi configurado. Avise a equipe AGI/Semobs.', 'NAO_CONFIGURADO');
    }

    const controle = new AbortController();
    const temporizador = setTimeout(() => controle.abort(), TEMPO_LIMITE_MS);
    let resposta;
    try {
      // O corpo vai como texto simples (sem Content-Type JSON) para que o navegador
      // não faça a pré-verificação CORS, que o Apps Script não atende.
      resposta = await fetch(endereco, {
        method: 'POST',
        body: JSON.stringify({ ...dados, acao }),
        signal: controle.signal,
      });
    } catch (erro) {
      throw new ErroDaApi('Sem conexão com o servidor. Verifique a internet e tente de novo.', 'SEM_CONEXAO');
    } finally {
      clearTimeout(temporizador);
    }

    let corpo;
    try {
      corpo = await resposta.json();
    } catch (erro) {
      throw new ErroDaApi('O servidor respondeu de forma inesperada. Tente de novo em alguns minutos.', 'RESPOSTA_INVALIDA');
    }
    if (!corpo.ok) throw new ErroDaApi(corpo.erro, corpo.codigo, corpo.detalhes);
    return corpo;
  }

  window.Ellos = Object.assign(window.Ellos || {}, { api: { chamar, ErroDaApi } });
})();
