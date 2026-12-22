#!/usr/bin/env node
/**
 * Copia para apps-script/ os módulos que o navegador e o servidor compartilham,
 * para que as regras de validação e as colunas do Excel sejam sempre as mesmas.
 * Uso: npm run sincronizar
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const COMPARTILHADOS = ['validadores.js', 'regras-cadastro.js', 'planilha.js'];

const destino = (arquivo) => path.join(RAIZ, 'apps-script', `Ellos_${path.basename(arquivo, '.js')}.gs`);

function conteudoEsperado(arquivo) {
  const original = fs.readFileSync(path.join(RAIZ, 'assets/js', arquivo), 'utf8');
  return `// Cópia gerada de assets/js/${arquivo}. Não edite aqui: edite o original e rode "npm run sincronizar".\n${original}`;
}

if (require.main === module) {
  COMPARTILHADOS.forEach((arquivo) => {
    fs.writeFileSync(destino(arquivo), conteudoEsperado(arquivo));
    console.log(`apps-script/${path.basename(destino(arquivo))} atualizado`);
  });
}

module.exports = { COMPARTILHADOS, destino, conteudoEsperado };
