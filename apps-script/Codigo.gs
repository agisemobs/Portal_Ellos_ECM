/**
 * Backend do Portal Ellos ECM (Google Apps Script vinculado à planilha de cadastros).
 *
 * Ações públicas:        enviarCadastro, entrar
 * Ações do painel admin: resumo, listar, atualizarStatus, excluir, sair (exigem sessão)
 *
 * Funções para rodar no editor: instalar, configurarSenha, testarAlertas.
 * Configuração em Configurações do projeto > Propriedades do script (veja o README).
 *
 * Os arquivos Ellos_*.gs são cópias de assets/js. Não edite esses arquivos aqui:
 * edite o original e rode "npm run sincronizar".
 */

const ABA_CADASTROS = 'Cadastros';
const ABA_REGISTRO = 'Registro';
const COLUNAS_CONTROLE = ['Protocolo', 'Recebido em', 'Perfil', 'Status', 'Atualizado em', 'Observação'];
const STATUS_INICIAL = 'Novo';
const STATUS = [STATUS_INICIAL, 'Em análise', 'Cadastrado no sistema', 'Recusado'];
const PERFIS = { contratada: 'Contratada', contratante: 'Contratante' };

const DURACAO_DA_SESSAO_S = 6 * 60 * 60; // limite máximo do CacheService
const TENTATIVAS_DE_LOGIN = 10;
const BLOQUEIO_DE_LOGIN_S = 15 * 60;
const ENVIOS_POR_HORA = 100;
const TEMPO_MINIMO_DE_PREENCHIMENTO_MS = 3000;
const ITERACOES_DO_HASH = 1000;
const TAMANHO_MINIMO_DA_SENHA = 10;
const TAMANHO_MAXIMO_DA_OBSERVACAO = 500;
const VERSAO_PADRAO_API_WHATSAPP = 'v26.0';

/** Erro causado pelo pedido; a mensagem é mostrada ao usuário. */
class ErroDeUso extends Error {
  constructor(mensagem, codigo, detalhes) {
    super(mensagem);
    this.codigo = codigo || 'PEDIDO_INVALIDO';
    this.detalhes = detalhes;
  }
}

/* ==================== Entrada ==================== */

function doGet() {
  return resposta({ ok: true, servico: 'Portal Ellos ECM' });
}

function doPost(evento) {
  let pedido;
  try {
    pedido = JSON.parse(evento.postData.contents);
  } catch (erro) {
    return resposta(falha(new ErroDeUso('Pedido inválido.')));
  }

  try {
    const publica = ACOES_PUBLICAS[pedido.acao];
    const restrita = ACOES_DO_PAINEL[pedido.acao];
    if (!publica && !restrita) throw new ErroDeUso('Ação desconhecida.');
    if (restrita) exigirSessao(pedido.token);
    return resposta(Object.assign({ ok: true }, (publica || restrita)(pedido)));
  } catch (erro) {
    if (erro instanceof ErroDeUso) return resposta(falha(erro));
    console.error(erro);
    registrar('Erro interno', String((erro && erro.stack) || erro));
    return resposta({
      ok: false,
      codigo: 'ERRO_INTERNO',
      erro: 'Erro no servidor. Tente de novo em alguns minutos.',
    });
  }
}

function falha(erro) {
  return { ok: false, codigo: erro.codigo, erro: erro.message, detalhes: erro.detalhes };
}

function resposta(conteudo) {
  return ContentService.createTextOutput(JSON.stringify(conteudo))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ==================== Cadastro (público) ==================== */

function enviarCadastro(pedido) {
  const perfil = pedido.perfil;
  const dados = pedido.dados;

  // Campo invisível preenchido: só um robô faz isso. Responde como sucesso para não dar pistas.
  if (pedido.site) {
    registrar('Envio descartado', 'Campo invisível preenchido (provável robô)');
    return { protocolo: 'ELLOS-0000-00000' };
  }
  if (!PERFIS[perfil] || !dados || typeof dados !== 'object') throw new ErroDeUso('Pedido inválido.');
  if (!(pedido.preenchidoEmMs >= TEMPO_MINIMO_DE_PREENCHIMENTO_MS)) {
    throw new ErroDeUso('Confira os dados e clique em Enviar cadastro de novo.', 'ENVIO_RAPIDO');
  }
  limitarFrequencia('envios', ENVIOS_POR_HORA, 60 * 60,
    'Muitos cadastros recebidos na última hora. Tente de novo mais tarde.');

  const limpos = Ellos.regras.limparDados(perfil, dados);
  const erros = Ellos.regras.validarCadastro(perfil, limpos);
  if (Object.keys(erros).length > 0) throw new ErroDeUso('Há campos com erro.', 'DADOS_INVALIDOS', erros);

  const linha = Ellos.planilha.montarLinha(limpos);
  const agora = new Date();
  const protocolo = comTrava(() => {
    const numero = proximoProtocolo(agora);
    abaCadastros().appendRow(
      [numero, agora, PERFIS[perfil], STATUS_INICIAL, agora, '']
        .concat(linha.map(([, valor]) => comoTexto(valor))),
    );
    return numero;
  });

  alertarNovoCadastro({ protocolo, perfil: PERFIS[perfil], campos: Object.fromEntries(linha) });
  return { protocolo };
}

function proximoProtocolo(data) {
  const config = PropertiesService.getScriptProperties();
  const ano = data.getFullYear();
  const numero = Number(config.getProperty(`CONTADOR_${ano}`) || 0) + 1;
  config.setProperty(`CONTADOR_${ano}`, String(numero));
  return `ELLOS-${ano}-${String(numero).padStart(5, '0')}`;
}

/**
 * O apóstrofo faz a planilha guardar o valor como texto: impede que um campo
 * vire fórmula (=, +, @) e que RG, CEP ou contrato percam zeros ou virem data.
 */
function comoTexto(valor) {
  return `'${valor}`;
}

/* ==================== Alertas ==================== */

function alertarNovoCadastro(cadastro) {
  const config = PropertiesService.getScriptProperties();
  [['E-mail', enviarAlertaPorEmail], ['WhatsApp', enviarAlertaPorWhatsApp]].forEach(([canal, enviar]) => {
    try {
      enviar(cadastro, config);
    } catch (erro) {
      // Uma falha no alerta nunca pode impedir o cadastro de ser salvo.
      registrar(`Falha no alerta por ${canal}`, `${cadastro.protocolo}: ${erro.message}`);
    }
  });
}

function listaDaPropriedade(config, nome) {
  return (config.getProperty(nome) || '').split(/[,;\n]/).map((item) => item.trim()).filter(Boolean);
}

/** E-mail para a equipe. Leva dados de identificação, nunca CPF, RG ou endereço. */
function enviarAlertaPorEmail(cadastro, config) {
  const destinatarios = listaDaPropriedade(config, 'EMAILS_ALERTA');
  if (destinatarios.length === 0) return;

  const c = cadastro.campos;
  const vinculo = cadastro.perfil === 'Contratada'
    ? ['Razão social', c['Razão Social']]
    : ['Secretaria', c.Secretaria];
  const linhas = [
    ['Protocolo', cadastro.protocolo],
    ['Perfil', cadastro.perfil],
    ['Nome', c['Nome Completo']],
    vinculo,
    ['Cargo', c.Cargo],
    ['Função', c['Função']],
    ['Contrato', c['Número do Contrato']],
  ].filter(([, valor]) => valor && valor.trim());

  const painel = config.getProperty('URL_PAINEL');
  const texto = linhas.map(([rotulo, valor]) => `${rotulo}: ${valor}`).join('\n')
    + (painel ? `\n\nAbra o painel para analisar: ${painel}` : '');
  const html = `<p>Um novo cadastro chegou pelo Portal Ellos ECM.</p><table cellpadding="4">${
    linhas.map(([rotulo, valor]) => `<tr><td><b>${escaparHtml(rotulo)}</b></td><td>${escaparHtml(valor)}</td></tr>`).join('')
  }</table>${painel ? `<p><a href="${escaparHtml(painel)}">Abrir o painel</a></p>` : ''}`;

  MailApp.sendEmail({
    to: destinatarios.join(','),
    subject: `Novo cadastro no Portal Ellos: ${cadastro.protocolo} (${cadastro.perfil})`,
    body: texto,
    htmlBody: html,
    name: 'Portal Ellos ECM',
  });
}

/**
 * WhatsApp pela API oficial (Cloud API da Meta), com modelo de mensagem aprovado.
 * A mensagem leva só o protocolo e o perfil: nenhum dado pessoal sai do Google.
 */
function enviarAlertaPorWhatsApp(cadastro, config) {
  const token = config.getProperty('WHATSAPP_TOKEN');
  const idDoNumero = config.getProperty('WHATSAPP_ID_NUMERO');
  const destinos = listaDaPropriedade(config, 'WHATSAPP_DESTINOS');
  if (!token || !idDoNumero || destinos.length === 0) return;

  const versao = config.getProperty('WHATSAPP_VERSAO_API') || VERSAO_PADRAO_API_WHATSAPP;
  const falhas = [];
  destinos.forEach((numero) => {
    const retorno = UrlFetchApp.fetch(`https://graph.facebook.com/${versao}/${idDoNumero}/messages`, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${token}` },
      muteHttpExceptions: true,
      payload: JSON.stringify({
        messaging_product: 'whatsapp',
        to: numero.replace(/\D/g, ''),
        type: 'template',
        template: {
          name: config.getProperty('WHATSAPP_MODELO') || 'novo_cadastro_portal',
          language: { code: config.getProperty('WHATSAPP_IDIOMA') || 'pt_BR' },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', text: cadastro.protocolo },
              { type: 'text', text: cadastro.perfil },
            ],
          }],
        },
      }),
    });
    const codigo = retorno.getResponseCode();
    if (codigo >= 300) falhas.push(`${numero}: HTTP ${codigo} ${retorno.getContentText().slice(0, 300)}`);
  });
  if (falhas.length > 0) throw new Error(falhas.join(' | '));
}

function escaparHtml(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/* ==================== Acesso ao painel ==================== */

function entrar(pedido) {
  const config = PropertiesService.getScriptProperties();
  const hashSalvo = config.getProperty('SENHA_HASH');
  if (!hashSalvo) {
    throw new ErroDeUso('A senha do painel ainda não foi definida. Veja o README.', 'NAO_CONFIGURADO');
  }

  const cache = CacheService.getScriptCache();
  const falhas = Number(cache.get('login:falhas') || 0);
  if (falhas >= TENTATIVAS_DE_LOGIN) {
    throw new ErroDeUso('Muitas tentativas com senha errada. Aguarde 15 minutos e tente de novo.', 'BLOQUEADO');
  }

  const senha = typeof pedido.senha === 'string' ? pedido.senha : '';
  if (!textosIguais(calcularHash(senha, config.getProperty('SENHA_SAL')), hashSalvo)) {
    cache.put('login:falhas', String(falhas + 1), BLOQUEIO_DE_LOGIN_S);
    registrar('Login recusado', `Tentativa ${falhas + 1} de ${TENTATIVAS_DE_LOGIN}`);
    throw new ErroDeUso('Senha incorreta.', 'SENHA_INCORRETA');
  }

  cache.remove('login:falhas');
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  cache.put(`sessao:${token}`, versaoDaSenha(config), DURACAO_DA_SESSAO_S);
  registrar('Login', 'Acesso ao painel');
  return { token, expiraEmMs: Date.now() + DURACAO_DA_SESSAO_S * 1000 };
}

function sair(pedido) {
  CacheService.getScriptCache().remove(`sessao:${pedido.token}`);
  return {};
}

function exigirSessao(token) {
  const valida = typeof token === 'string' && /^[0-9a-f]{64}$/.test(token)
    && CacheService.getScriptCache().get(`sessao:${token}`)
      === versaoDaSenha(PropertiesService.getScriptProperties());
  if (!valida) throw new ErroDeUso('Sua sessão expirou. Entre de novo.', 'SESSAO_EXPIRADA');
}

/** Trocar a senha muda a versão e encerra todas as sessões abertas. */
function versaoDaSenha(config) {
  return config.getProperty('SENHA_VERSAO') || '1';
}

function calcularHash(senha, sal) {
  const hex = (texto) => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto, Utilities.Charset.UTF_8)
    .map((byte) => (byte & 0xff).toString(16).padStart(2, '0')).join('');
  let hash = hex(sal + senha);
  for (let i = 0; i < ITERACOES_DO_HASH; i++) hash = hex(sal + hash);
  return hash;
}

function textosIguais(a, b) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

/* ==================== Painel ==================== */

function resumo() {
  const aba = abaCadastros();
  const total = aba.getLastRow() - 1;
  if (total === 0) return { total: 0, novos: 0, ultimoProtocolo: null };
  const linhas = aba.getRange(2, 1, total, 4).getValues();
  return {
    total,
    novos: linhas.filter((linha) => linha[3] === STATUS_INICIAL).length,
    ultimoProtocolo: linhas[linhas.length - 1][0],
  };
}

function listar() {
  const [cabecalho, ...linhas] = abaCadastros().getDataRange().getValues();
  const iso = (valor) => (valor instanceof Date ? valor.toISOString() : String(valor));
  const n = COLUNAS_CONTROLE.length;
  return {
    status: STATUS,
    colunas: cabecalho.slice(n),
    cadastros: linhas.reverse().map((linha) => ({
      protocolo: linha[0],
      recebidoEm: iso(linha[1]),
      perfil: linha[2],
      status: linha[3],
      atualizadoEm: iso(linha[4]),
      observacao: String(linha[5]),
      valores: linha.slice(n).map(String),
    })),
  };
}

function atualizarStatus(pedido) {
  if (!STATUS.includes(pedido.status)) throw new ErroDeUso('Status inválido.');
  const observacao = typeof pedido.observacao === 'string' ? pedido.observacao.trim() : '';
  if (observacao.length > TAMANHO_MAXIMO_DA_OBSERVACAO) {
    throw new ErroDeUso(`A observação pode ter no máximo ${TAMANHO_MAXIMO_DA_OBSERVACAO} caracteres.`);
  }

  const agora = new Date();
  comTrava(() => {
    const aba = abaCadastros();
    aba.getRange(linhaDoProtocolo(aba, pedido.protocolo), 4, 1, 3)
      .setValues([[pedido.status, agora, observacao ? comoTexto(observacao) : '']]);
  });
  registrar('Status alterado', `${pedido.protocolo}: ${pedido.status}`);
  return { atualizadoEm: agora.toISOString() };
}

function excluir(pedido) {
  comTrava(() => {
    const aba = abaCadastros();
    aba.deleteRow(linhaDoProtocolo(aba, pedido.protocolo));
  });
  registrar('Cadastro excluído', pedido.protocolo);
  return {};
}

function linhaDoProtocolo(aba, protocolo) {
  const total = aba.getLastRow() - 1;
  const protocolos = total > 0 ? aba.getRange(2, 1, total, 1).getValues().map((linha) => linha[0]) : [];
  const indice = protocolos.indexOf(protocolo);
  if (typeof protocolo !== 'string' || indice === -1) {
    throw new ErroDeUso('Cadastro não encontrado. Ele pode ter sido excluído por outra pessoa da equipe.', 'NAO_ENCONTRADO');
  }
  return indice + 2;
}

const ACOES_PUBLICAS = { enviarCadastro, entrar };
const ACOES_DO_PAINEL = { resumo, listar, atualizarStatus, excluir, sair };

/* ==================== Apoio ==================== */

function abaCadastros() {
  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_CADASTROS);
  if (!aba) throw new Error('Aba "Cadastros" não encontrada. Rode a função instalar no editor.');
  return aba;
}

function comTrava(tarefa) {
  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    return tarefa();
  } finally {
    trava.releaseLock();
  }
}

function limitarFrequencia(chave, maximo, janelaS, mensagem) {
  const cache = CacheService.getScriptCache();
  const contagem = Number(cache.get(`limite:${chave}`) || 0);
  if (contagem >= maximo) throw new ErroDeUso(mensagem, 'LIMITE');
  cache.put(`limite:${chave}`, String(contagem + 1), janelaS);
}

/** Histórico de acessos, alterações e falhas, na aba "Registro". */
function registrar(evento, detalhes) {
  try {
    const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ABA_REGISTRO);
    if (aba) aba.appendRow([new Date(), evento, comoTexto(String(detalhes).slice(0, 1000))]);
  } catch (erro) {
    console.error(erro);
  }
}

/* ==================== Rodar no editor ==================== */

/** Cria as abas "Cadastros" e "Registro". Pode ser rodada de novo sem apagar nada. */
function instalar() {
  const planilha = SpreadsheetApp.getActiveSpreadsheet();
  const criar = (nome, colunas) => {
    if (planilha.getSheetByName(nome)) return;
    const aba = planilha.insertSheet(nome);
    aba.appendRow(colunas);
    aba.setFrozenRows(1);
    aba.getRange(1, 1, 1, colunas.length).setFontWeight('bold');
  };
  criar(ABA_CADASTROS, COLUNAS_CONTROLE.concat(Ellos.planilha.COLUNAS));
  criar(ABA_REGISTRO, ['Data', 'Evento', 'Detalhes']);
  console.log('Abas prontas.');
}

/** Transforma a propriedade NOVA_SENHA na senha do painel e apaga o texto da senha. */
function configurarSenha() {
  const config = PropertiesService.getScriptProperties();
  const nova = config.getProperty('NOVA_SENHA');
  if (!nova || nova.length < TAMANHO_MINIMO_DA_SENHA) {
    throw new Error(`Crie a propriedade NOVA_SENHA com pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres e rode de novo.`);
  }
  const sal = Utilities.getUuid();
  config.setProperties({
    SENHA_SAL: sal,
    SENHA_HASH: calcularHash(nova, sal),
    SENHA_VERSAO: String(Date.now()),
  });
  config.deleteProperty('NOVA_SENHA');
  console.log('Senha definida. Sessões abertas foram encerradas.');
}

/** Envia um alerta de teste pelos canais configurados, sem criar cadastro. */
function testarAlertas() {
  const cadastro = {
    protocolo: 'ELLOS-TESTE',
    perfil: 'Contratada',
    campos: { 'Nome Completo': 'TESTE DE ALERTA', Cargo: 'TESTE' },
  };
  const config = PropertiesService.getScriptProperties();
  enviarAlertaPorEmail(cadastro, config);
  enviarAlertaPorWhatsApp(cadastro, config);
  console.log('Alertas enviados. Confira o e-mail e o WhatsApp.');
}
