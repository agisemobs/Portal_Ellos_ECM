#!/usr/bin/env node
/**
 * Roda o site no computador com um backend simulado (sem Google), para testar
 * o cadastro e o painel antes de publicar. Os dados ficam só na memória.
 * Uso: npm run local   (depois abra http://localhost:8080)
 */
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { criarAmbiente } = require('../testes/apps-script-simulado.js');

const RAIZ = path.join(__dirname, '..');
const PORTA = Number(process.env.PORTA) || 8080;
const SENHA = process.env.SENHA || 'senha-local-123';
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.woff2': 'font/woff2',
};

const backend = criarAmbiente();
backend.executar('instalar');
backend.definirPropriedade('NOVA_SENHA', SENHA);
backend.executar('configurarSenha');
backend.definirPropriedade('EMAILS_ALERTA', 'equipe@exemplo.gov.br');
backend.definirPropriedade('URL_PAINEL', `http://localhost:${PORTA}/admin/`);

const CONFIG_LOCAL = `window.Ellos = Object.assign(window.Ellos || {}, {
  config: { enderecoApi: '/api', intervaloDeAlertasMs: Number(new URLSearchParams(location.search).get('intervalo')) || 5000 },
});\n`;

function responderApi(pedido, resposta) {
  let corpo = '';
  pedido.on('data', (parte) => { corpo += parte; });
  pedido.on('end', () => {
    const antes = backend.emails.length;
    const saida = backend.chamarTexto(corpo);
    backend.emails.slice(antes).forEach((email) => console.log(`[alerta por e-mail] ${email.subject}`));
    resposta.writeHead(200, { 'Content-Type': 'application/json' });
    resposta.end(JSON.stringify(saida));
  });
}

http.createServer((pedido, resposta) => {
  const caminho = decodeURIComponent(new URL(pedido.url, 'http://local').pathname);
  if (pedido.method === 'POST' && caminho === '/api') return responderApi(pedido, resposta);
  if (caminho === '/assets/js/config.js') {
    resposta.writeHead(200, { 'Content-Type': 'text/javascript' });
    return resposta.end(CONFIG_LOCAL);
  }

  let arquivo = path.join(RAIZ, path.normalize(caminho));
  if (!arquivo.startsWith(RAIZ)) { resposta.writeHead(403); return resposta.end(); }
  if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory()) arquivo = path.join(arquivo, 'index.html');
  if (!fs.existsSync(arquivo)) { resposta.writeHead(404); return resposta.end('Não encontrado'); }
  resposta.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo)] || 'application/octet-stream' });
  fs.createReadStream(arquivo).pipe(resposta);
}).listen(PORTA, () => {
  console.log(`Site:   http://localhost:${PORTA}`);
  console.log(`Painel: http://localhost:${PORTA}/admin/  (senha: ${SENHA})`);
  console.log('Backend simulado: os dados somem ao fechar.');
});
