'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cpfValido, calcularIdade, validarCampo } = require('../assets/js/validadores.js');
const mascaras = require('../assets/js/mascaras.js');
const { formatarEndereco } = require('../assets/js/cep.js');
const planilha = require('../assets/js/planilha.js');

test('CPF: confere dígitos verificadores e recusa sequências repetidas', () => {
  assert.equal(cpfValido('529.982.247-25'), true);
  assert.equal(cpfValido('529.982.247-24'), false);
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(cpfValido('123'), false);
});

test('idade considera se o aniversário já passou', () => {
  const hoje = new Date(2026, 5, 15);
  assert.equal(calcularIdade('2010-06-15', hoje), 16);
  assert.equal(calcularIdade('2010-06-16', hoje), 15);
});

test('campo opcional só é validado quando preenchido', () => {
  assert.equal(validarCampo('cepEmpresa', '', false), '');
  assert.match(validarCampo('cepEmpresa', '123', false), /CEP inválido/);
  assert.equal(validarCampo('cargo', ' ', true), 'Este campo é obrigatório');
});

test('nome aceita acentos, apóstrofo e hífen, mas não números', () => {
  assert.equal(validarCampo('nomeCompleto', "JOÃO D'ÁVILA SÁ-REIS", true), '');
  assert.notEqual(validarCampo('nomeCompleto', 'JOAO 2', true), '');
});

test('máscaras formatam durante a digitação', () => {
  assert.equal(mascaras.cpf('52998224725'), '529.982.247-25');
  assert.equal(mascaras.cpf('5299'), '529.9');
  assert.equal(mascaras.cep('32017900'), '32017-900');
  assert.equal(mascaras.telefone('3133333333'), '(31) 3333-3333');
  assert.equal(mascaras.telefone('31992799029'), '(31) 99279-9029');
});

test('endereço sem logradouro não deixa vírgulas sobrando', () => {
  assert.equal(formatarEndereco({ logradouro: '', bairro: '', localidade: 'Florestal', uf: 'MG' }), 'FLORESTAL - MG');
});

test('planilha mantém as 23 colunas na ordem combinada', () => {
  assert.deepEqual(planilha.montarLinha({}).map(([coluna]) => coluna), [
    'Nome Completo', 'E-mail', 'CPF', 'RG', 'Data de Nascimento', 'Telefone', 'CEP',
    'Endereço Residencial', 'Número', 'Complemento', 'Razão Social', 'Telefone da Empresa',
    'CEP da Empresa', 'Endereço da Empresa', 'Cargo', 'Função', 'Matrícula', 'Tipo de Registro',
    'Número de Registro', 'RT Principal / Ato de Designação', 'Atividades', 'Número do Contrato',
    'Secretaria',
  ]);
});

test('planilha converte data, registro "Outro" e endereço da empresa', () => {
  const linha = Object.fromEntries(planilha.montarLinha({
    dataNascimento: '1990-01-31', tipoRegistro: 'OUTRO', outroRegistro: 'crm',
    enderecoEmpresaCompleto: 'RUA A', numeroEmpresa: '10', rtPrincipal: 'nao',
    atividades: ['diario'],
  }));
  assert.equal(linha['Data de Nascimento'], '31/01/1990');
  assert.equal(linha['Tipo de Registro'], 'CRM');
  assert.equal(linha['Endereço da Empresa'], 'RUA A, Nº 10');
  assert.equal(linha['RT Principal / Ato de Designação'], 'NÃO');
  assert.equal(linha.Atividades, 'LANÇAR/EDITAR DIÁRIO DE OBRA');
});

test('nome do arquivo traz data e hora', () => {
  assert.equal(planilha.nomeDoArquivo(undefined, new Date(2026, 0, 5, 9, 7)), 'cadastro_usuario_20260105_0907.xlsx');
  assert.equal(planilha.nomeDoArquivo('cadastros', new Date(2026, 0, 5, 9, 7)), 'cadastros_20260105_0907.xlsx');
});

const regras = require('../assets/js/regras-cadastro.js');

test('regras do cadastro: contratante não precisa de atividades nem razão social', () => {
  const dados = regras.limparDados('contratante', {
    nomeCompleto: 'MARIA', email: 'm@x.com', cpf: '529.982.247-25', dataNascimento: '1990-01-01',
    telefone: '(31) 3333-3333', cep: '32017-900', cargo: 'A', funcao: 'B',
    tipoRegistro: 'OUTRO', numeroRegistro: '1', rtPrincipal: 'nao',
  });
  assert.deepEqual(regras.validarCadastro('contratante', dados), { outroRegistro: 'Informe o tipo de registro' });
});

test('regras do cadastro limitam o tamanho de cada campo', () => {
  const dados = regras.limparDados('contratante', { contrato: 'X'.repeat(301) });
  assert.match(regras.validarCadastro('contratante', dados).contrato, /máximo/);
});
