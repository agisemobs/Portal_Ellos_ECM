'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { criarAmbiente } = require('./apps-script-simulado.js');
const { COMPARTILHADOS, destino, conteudoEsperado } = require('../ferramentas/sincronizar-apps-script.js');

const SENHA = 'senha-de-teste-forte';

const CONTRATADA = {
  nomeCompleto: 'JOSÉ DA CONCEIÇÃO', email: 'jose@teste.com', cpf: '529.982.247-25', rg: '012345678',
  dataNascimento: '1985-03-09', telefone: '(31) 99123-4567', cep: '32017-900', numero: '10',
  endereco: 'PRAÇA TANCREDO NEVES, CAMILO ALVES, CONTAGEM - MG', razaoSocial: 'OBRAS & CIA',
  cargo: 'ENGENHEIRO', funcao: 'FISCAL', tipoRegistro: 'CREA', numeroRegistro: 'MG 123',
  rtPrincipal: 'sim', atividades: ['diario'], contrato: '001/2026',
};

function preparar() {
  const backend = criarAmbiente();
  backend.executar('instalar');
  backend.definirPropriedade('NOVA_SENHA', SENHA);
  backend.executar('configurarSenha');
  return backend;
}

const enviar = (backend, dados = CONTRATADA, extra = {}) => backend.chamar({
  acao: 'enviarCadastro', perfil: 'contratada', dados, preenchidoEmMs: 60000, ...extra,
});
const entrar = (backend) => backend.chamar({ acao: 'entrar', senha: SENHA }).token;

test('cópias dos módulos no Apps Script estão sincronizadas', () => {
  for (const arquivo of COMPARTILHADOS) {
    assert.equal(fs.readFileSync(destino(arquivo), 'utf8'), conteudoEsperado(arquivo),
      `apps-script desatualizado: rode "npm run sincronizar"`);
  }
});

test('cadastro válido é gravado com protocolo sequencial e como texto', () => {
  const backend = preparar();
  const ano = new Date().getFullYear();
  assert.equal(enviar(backend).protocolo, `ELLOS-${ano}-00001`);
  assert.equal(enviar(backend).protocolo, `ELLOS-${ano}-00002`);

  const [cabecalho, linha] = backend.abas.get('Cadastros').linhas;
  const valor = (coluna) => linha[cabecalho.indexOf(coluna)];
  assert.equal(valor('Status'), 'Novo');
  assert.equal(valor('Perfil'), 'Contratada');
  assert.equal(valor('RG'), '012345678', 'zero à esquerda preservado');
  assert.equal(valor('Atividades'), 'LANÇAR/EDITAR DIÁRIO DE OBRA');
  assert.equal(valor('Data de Nascimento'), '09/03/1985');
});

test('servidor recusa dados inválidos mesmo que o navegador tenha deixado passar', () => {
  const backend = preparar();
  const resposta = enviar(backend, { ...CONTRATADA, cpf: '111.111.111-11', atividades: [], dataNascimento: 'ontem' });
  assert.equal(resposta.codigo, 'DADOS_INVALIDOS');
  assert.deepEqual(Object.keys(resposta.detalhes).sort(), ['atividades', 'cpf', 'dataNascimento']);
  assert.equal(backend.abas.get('Cadastros').linhas.length, 1);
});

test('campos extras são descartados e fórmulas não são executadas', () => {
  const backend = preparar();
  enviar(backend, { ...CONTRATADA, contrato: '=IMPORTXML("http://x")', admin: 'sim' });
  const linha = backend.abas.get('Cadastros').linhas[1];
  assert.ok(linha.includes('=IMPORTXML("HTTP://X")'), 'guardado como texto');
  assert.ok(!linha.includes('sim'));
});

test('robôs: campo invisível é descartado e envio instantâneo é recusado', () => {
  const backend = preparar();
  assert.equal(enviar(backend, CONTRATADA, { site: 'http://spam' }).ok, true);
  assert.equal(enviar(backend, CONTRATADA, { preenchidoEmMs: 500 }).codigo, 'ENVIO_RAPIDO');
  assert.equal(backend.abas.get('Cadastros').linhas.length, 1);
});

test('alerta por e-mail identifica o cadastro sem expor CPF, RG ou endereço', () => {
  const backend = preparar();
  backend.definirPropriedade('EMAILS_ALERTA', 'a@semobs.gov.br, b@semobs.gov.br');
  backend.definirPropriedade('URL_PAINEL', 'https://exemplo.github.io/portal/admin/');
  const { protocolo } = enviar(backend);
  const [email] = backend.emails;
  assert.equal(email.to, 'a@semobs.gov.br,b@semobs.gov.br');
  assert.match(email.subject, new RegExp(protocolo));
  assert.match(email.body, /JOSÉ DA CONCEIÇÃO/);
  assert.match(email.body, /admin/);
  for (const sensivel of ['529.982.247-25', '012345678', 'TANCREDO']) assert.doesNotMatch(email.body + email.htmlBody, new RegExp(sensivel));
  assert.match(email.htmlBody, /OBRAS &#38; CIA/, 'HTML escapado');
});

test('alerta por WhatsApp usa o modelo aprovado e só leva protocolo e perfil', () => {
  const backend = preparar();
  backend.definirPropriedade('WHATSAPP_TOKEN', 'tok');
  backend.definirPropriedade('WHATSAPP_ID_NUMERO', '123');
  backend.definirPropriedade('WHATSAPP_DESTINOS', '+55 (31) 99279-9029');
  const { protocolo } = enviar(backend);
  const [requisicao] = backend.requisicoes;
  assert.equal(requisicao.url, 'https://graph.facebook.com/v26.0/123/messages');
  assert.equal(requisicao.headers.Authorization, 'Bearer tok');
  const corpo = JSON.parse(requisicao.payload);
  assert.equal(corpo.to, '5531992799029');
  assert.equal(corpo.template.name, 'novo_cadastro_portal');
  assert.deepEqual(corpo.template.components[0].parameters.map((p) => p.text), [protocolo, 'Contratada']);
});

test('falha nos alertas não perde o cadastro e fica registrada', () => {
  const backend = preparar();
  backend.definirPropriedade('EMAILS_ALERTA', 'a@semobs.gov.br');
  backend.definirPropriedade('WHATSAPP_TOKEN', 'tok');
  backend.definirPropriedade('WHATSAPP_ID_NUMERO', '123');
  backend.definirPropriedade('WHATSAPP_DESTINOS', '5531992799029');
  backend.estado.falharEmail = true;
  backend.estado.respostaHttp = { codigo: 401, texto: '{"error":"token expirado"}' };
  assert.equal(enviar(backend).ok, true);
  assert.equal(backend.abas.get('Cadastros').linhas.length, 2);
  const eventos = backend.abas.get('Registro').linhas.map((l) => `${l[1]} ${l[2]}`).join('\n');
  assert.match(eventos, /Falha no alerta por E-mail.*Cota/);
  assert.match(eventos, /Falha no alerta por WhatsApp.*HTTP 401/);
});

test('painel exige sessão válida', () => {
  const backend = preparar();
  for (const token of [undefined, 'abc', 'f'.repeat(64)]) {
    assert.equal(backend.chamar({ acao: 'listar', token }).codigo, 'SESSAO_EXPIRADA');
  }
  assert.equal(backend.chamar({ acao: 'entrar', senha: 'errada' }).codigo, 'SENHA_INCORRETA');
  const token = entrar(backend);
  assert.equal(backend.chamar({ acao: 'listar', token }).ok, true);
  backend.chamar({ acao: 'sair', token });
  assert.equal(backend.chamar({ acao: 'listar', token }).codigo, 'SESSAO_EXPIRADA');
});

test('senha nunca fica salva em texto e trocar a senha encerra as sessões', () => {
  const backend = preparar();
  assert.equal(backend.propriedade('NOVA_SENHA'), null);
  assert.notEqual(backend.propriedade('SENHA_HASH'), SENHA);
  const token = entrar(backend);
  backend.definirPropriedade('NOVA_SENHA', 'outra-senha-forte');
  backend.executar('configurarSenha');
  assert.equal(backend.chamar({ acao: 'resumo', token }).codigo, 'SESSAO_EXPIRADA');
  assert.equal(backend.chamar({ acao: 'entrar', senha: SENHA }).codigo, 'SENHA_INCORRETA');
});

test('senha curta demais é recusada na configuração', () => {
  const backend = criarAmbiente();
  backend.definirPropriedade('NOVA_SENHA', '123');
  assert.throws(() => backend.executar('configurarSenha'), /pelo menos 10/);
});

test('login bloqueia após 10 erros e libera depois de 15 minutos', () => {
  const backend = preparar();
  for (let i = 0; i < 10; i++) backend.chamar({ acao: 'entrar', senha: 'errada' });
  assert.equal(backend.chamar({ acao: 'entrar', senha: SENHA }).codigo, 'BLOQUEADO');
  backend.avancarRelogio(15 * 60 * 1000 + 1);
  assert.equal(backend.chamar({ acao: 'entrar', senha: SENHA }).ok, true);
});

test('sessão expira em 6 horas', () => {
  const backend = preparar();
  const token = entrar(backend);
  backend.avancarRelogio(6 * 60 * 60 * 1000 + 1);
  assert.equal(backend.chamar({ acao: 'resumo', token }).codigo, 'SESSAO_EXPIRADA');
});

test('resumo, lista, mudança de status e exclusão', () => {
  const backend = preparar();
  const token = entrar(backend);
  assert.deepEqual(
    { ...backend.chamar({ acao: 'resumo', token }) },
    { ok: true, total: 0, novos: 0, ultimoProtocolo: null },
  );
  const primeiro = enviar(backend).protocolo;
  const segundo = enviar(backend).protocolo;

  const lista = backend.chamar({ acao: 'listar', token });
  assert.deepEqual(lista.cadastros.map((c) => c.protocolo), [segundo, primeiro], 'mais recente primeiro');
  assert.equal(lista.colunas.length, 23);
  assert.equal(lista.cadastros[0].valores[lista.colunas.indexOf('CPF')], '529.982.247-25');

  assert.equal(backend.chamar({ acao: 'atualizarStatus', token, protocolo: primeiro, status: 'Cadastrado no sistema', observacao: 'Acesso criado' }).ok, true);
  assert.equal(backend.chamar({ acao: 'atualizarStatus', token, protocolo: primeiro, status: 'Qualquer' }).ok, false);
  const resumo = backend.chamar({ acao: 'resumo', token });
  assert.equal(resumo.novos, 1);
  assert.equal(resumo.ultimoProtocolo, segundo);

  assert.equal(backend.chamar({ acao: 'excluir', token, protocolo: segundo }).ok, true);
  assert.equal(backend.chamar({ acao: 'excluir', token, protocolo: segundo }).codigo, 'NAO_ENCONTRADO');
  const [restante] = backend.chamar({ acao: 'listar', token }).cadastros;
  assert.equal(restante.observacao, 'Acesso criado');
  assert.match(backend.abas.get('Registro').linhas.map((l) => l[1]).join(), /Cadastro excluído/);
});

test('pedidos malformados recebem erro claro', () => {
  const backend = preparar();
  assert.equal(backend.chamarTexto('não é json').ok, false);
  assert.equal(backend.chamar({ acao: 'apagarTudo' }).erro, 'Ação desconhecida.');
  assert.equal(enviar(backend, CONTRATADA, { perfil: 'admin' }).ok, false);
});
