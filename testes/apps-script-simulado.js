/**
 * Simulação do ambiente do Google Apps Script (planilha, cache, propriedades,
 * e-mail, UrlFetch) para testar o backend sem Google. Usada nos testes e em
 * "npm run local".
 */
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PASTA = path.join(__dirname, '..', 'apps-script');
const ARQUIVOS = ['Ellos_validadores.gs', 'Ellos_regras-cadastro.gs', 'Ellos_planilha.gs', 'Codigo.gs'];

function criarAmbiente({ silencioso = true } = {}) {
  const abas = new Map();
  const propriedades = new Map();
  const cache = new Map();
  const emails = [];
  const requisicoes = [];
  const estado = { deslocamentoMs: 0, respostaHttp: { codigo: 200, texto: '{}' }, falharEmail: false };
  const relogio = () => Date.now() + estado.deslocamentoMs;

  // Como no Sheets: o apóstrofo inicial força texto e não fica no valor.
  const celula = (valor) => (typeof valor === 'string' && valor.startsWith("'") ? valor.slice(1) : valor);

  function criarAba(nome) {
    const linhas = [];
    const aba = {
      linhas,
      appendRow(valores) { linhas.push(valores.map(celula)); return aba; },
      getLastRow: () => linhas.length,
      getLastColumn: () => Math.max(0, ...linhas.map((l) => l.length)),
      getRange(l, c, nl = 1, nc = 1) {
        const intervalo = {
          getValues: () => Array.from({ length: nl }, (_, i) => Array.from({ length: nc },
            (__, j) => ((linhas[l - 1 + i] || [])[c - 1 + j] ?? ''))),
          setValues(valores) {
            valores.forEach((linha, i) => linha.forEach((v, j) => {
              linhas[l - 1 + i] = linhas[l - 1 + i] || [];
              linhas[l - 1 + i][c - 1 + j] = celula(v);
            }));
            return intervalo;
          },
          setFontWeight: () => intervalo,
        };
        return intervalo;
      },
      getDataRange: () => aba.getRange(1, 1, Math.max(linhas.length, 1), Math.max(aba.getLastColumn(), 1)),
      deleteRow(n) { linhas.splice(n - 1, 1); return aba; },
      setFrozenRows: () => aba,
    };
    return aba;
  }

  const planilha = {
    getSheetByName: (nome) => abas.get(nome) || null,
    insertSheet(nome) { const aba = criarAba(nome); abas.set(nome, aba); return aba; },
  };

  const propriedadesDoScript = {
    getProperty: (k) => (propriedades.has(k) ? propriedades.get(k) : null),
    setProperty(k, v) { propriedades.set(k, String(v)); return propriedadesDoScript; },
    setProperties(objeto) { Object.entries(objeto).forEach(([k, v]) => propriedades.set(k, String(v))); return propriedadesDoScript; },
    deleteProperty(k) { propriedades.delete(k); return propriedadesDoScript; },
  };

  const contexto = vm.createContext({
    console: silencioso ? { log() {}, error() {}, warn() {} } : console,
    SpreadsheetApp: { getActiveSpreadsheet: () => planilha },
    PropertiesService: { getScriptProperties: () => propriedadesDoScript },
    CacheService: {
      getScriptCache: () => ({
        get(k) { const e = cache.get(k); return e && e.expira > relogio() ? e.valor : null; },
        put(k, v, segundos) { cache.set(k, { valor: String(v), expira: relogio() + segundos * 1000 }); },
        remove(k) { cache.delete(k); },
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      computeDigest: (_, texto) => [...crypto.createHash('sha256').update(texto, 'utf8').digest()]
        .map((b) => (b > 127 ? b - 256 : b)),
      DigestAlgorithm: { SHA_256: 'SHA_256' },
      Charset: { UTF_8: 'UTF_8' },
    },
    MailApp: {
      sendEmail(mensagem) {
        if (estado.falharEmail) throw new Error('Cota diária de e-mails esgotada');
        emails.push(mensagem);
      },
    },
    UrlFetchApp: {
      fetch(url, opcoes) {
        requisicoes.push({ url, ...opcoes });
        return { getResponseCode: () => estado.respostaHttp.codigo, getContentText: () => estado.respostaHttp.texto };
      },
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (conteudo) => ({ conteudo, setMimeType() { return this; } }),
    },
  });
  ARQUIVOS.forEach((arquivo) => {
    vm.runInContext(fs.readFileSync(path.join(PASTA, arquivo), 'utf8'), contexto, { filename: arquivo });
  });

  return {
    abas, emails, requisicoes, estado,
    chamar: (pedido) => JSON.parse(contexto.doPost({ postData: { contents: JSON.stringify(pedido) } }).conteudo),
    chamarTexto: (texto) => JSON.parse(contexto.doPost({ postData: { contents: texto } }).conteudo),
    executar: (funcao) => contexto[funcao](),
    definirPropriedade: (k, v) => propriedades.set(k, v),
    propriedade: (k) => (propriedades.has(k) ? propriedades.get(k) : null),
    avancarRelogio: (ms) => { estado.deslocamentoMs += ms; },
  };
}

module.exports = { criarAmbiente };
