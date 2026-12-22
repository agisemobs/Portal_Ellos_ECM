'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const tutoriais = require('../assets/js/dados-tutoriais.js');

const RAIZ = path.join(__dirname, '..');
const PAGINAS = ['index.html', 'admin/index.html', ...fs.readdirSync(path.join(RAIZ, 'paginas')).map((p) => `paginas/${p}`)];
const ler = (arquivo) => fs.readFileSync(path.join(RAIZ, arquivo), 'utf8');

test('todo link e recurso interno das páginas existe', () => {
  for (const pagina of PAGINAS) {
    for (const [, destino] of ler(pagina).matchAll(/(?:href|src)="([^"#]+)"/g)) {
      if (/^(https?|mailto):/.test(destino)) continue;
      const arquivo = path.join(RAIZ, path.dirname(pagina), destino);
      assert.ok(fs.existsSync(arquivo), `${pagina} aponta para ${destino}, que não existe`);
    }
  }
});

for (const perfil of ['contratada', 'contratante']) {
  test(`catálogo da ${perfil} corresponde aos PDFs da pasta`, () => {
    const itens = tutoriais[perfil].flatMap((grupo) => grupo.itens);
    const pasta = path.join(RAIZ, 'documentos', perfil);
    assert.deepEqual(itens.map((i) => i.arquivo).sort(), fs.readdirSync(pasta).sort());
    for (const { arquivo, bytes } of itens) {
      assert.equal(fs.statSync(path.join(pasta, arquivo)).size, bytes, `tamanho de ${arquivo}`);
    }
  });
}

test('cabeçalho e rodapé são iguais em todas as páginas', () => {
  const trecho = (html, tag) => html.match(new RegExp(`<${tag}[\\s\\S]*?</${tag}>`))[0].replaceAll('../', '');
  for (const tag of ['header', 'footer']) {
    const versoes = new Set(PAGINAS.map((pagina) => trecho(ler(pagina), tag)));
    assert.equal(versoes.size, 1, `<${tag}> diferente entre as páginas`);
  }
});

const regras = require('../assets/js/regras-cadastro.js');

for (const perfil of ['contratada', 'contratante']) {
  test(`campos obrigatórios da página da ${perfil} batem com as regras do servidor`, () => {
    const html = ler(`paginas/cadastro-${perfil}.html`);
    const obrigatorios = [...html.matchAll(/<(?:input|select)[^>]*\bname="([^"]+)"[^>]*\brequired\b/g)].map((m) => m[1]);
    assert.deepEqual(obrigatorios.sort(), [...regras.OBRIGATORIOS[perfil]].sort());
  });
}

test('todas as páginas têm o botão de acesso à área admin no rodapé', () => {
  for (const pagina of PAGINAS) {
    const rodape = ler(pagina).match(/<footer[\s\S]*?<\/footer>/)[0];
    assert.match(rodape, /href="(\.\.\/)?admin\/index\.html">Área administrativa</, pagina);
  }
});
