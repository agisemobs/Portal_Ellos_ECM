/** Painel administrativo: login, lista de cadastros, alertas de novos envios e exportação. */
(function () {
  'use strict';

  const { api, planilha, config } = window.Ellos;
  const CHAVE_DA_SESSAO = 'ellos-painel-sessao';
  const $ = (id) => document.getElementById(id);

  const telaLogin = $('tela-login');
  const formLogin = $('form-login');
  const campoSenha = $('senha');
  const painel = $('painel');
  const titulo = $('titulo');
  const subtitulo = $('subtitulo');
  const situacao = $('situacao');
  const avisoNovos = $('aviso-novos');
  const filtroPerfil = $('filtro-perfil');
  const filtroStatus = $('filtro-status');
  const busca = $('busca');
  const botaoExportar = $('exportar');
  const corpoTabela = $('linhas');
  const vazio = $('vazio');
  const detalhe = $('detalhe');
  const selectStatus = $('status-cadastro');
  const campoObservacao = $('observacao');
  const avisoDetalhe = $('detalhe-status');
  const botaoAvisos = $('ativar-avisos');

  const estado = {
    token: null,
    colunas: [],
    cadastros: [],
    conhecidos: new Set(),
    chegaramAgora: new Set(),
    ultimoProtocolo: undefined,
    temporizador: null,
    aberto: null,
    som: null,
  };

  /* ===== Utilidades ===== */

  const indiceDa = (coluna) => estado.colunas.indexOf(coluna);
  const valorDe = (cadastro, coluna) => (cadastro.valores[indiceDa(coluna)] || '').trim();
  const nomeDe = (cadastro) => valorDe(cadastro, 'Nome Completo') || '(sem nome)';
  const formatarData = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const agoraCurto = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // A lista chega do servidor com o mais recente primeiro.
  const maisRecente = (cadastros) => cadastros[0].protocolo;
  const classeDoStatus = (status) => `etiqueta etiqueta--${normalizar(status).replace(/\s+/g, '-')}`;

  function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  }

  function mostrarMensagem(elemento, mensagem, tipo) {
    elemento.textContent = mensagem;
    elemento.className = `status status--${tipo}`;
    elemento.hidden = !mensagem;
  }

  /* ===== Sessão ===== */

  async function chamar(acao, dados = {}) {
    try {
      return await api.chamar(acao, { ...dados, token: estado.token });
    } catch (erro) {
      if (erro.codigo === 'SESSAO_EXPIRADA') encerrar(erro.message);
      throw erro;
    }
  }

  function lerSessaoSalva() {
    try {
      const sessao = JSON.parse(sessionStorage.getItem(CHAVE_DA_SESSAO));
      return sessao && sessao.expiraEmMs > Date.now() ? sessao.token : null;
    } catch (erro) {
      return null;
    }
  }

  function salvarSessao(token, expiraEmMs) {
    try {
      sessionStorage.setItem(CHAVE_DA_SESSAO, JSON.stringify({ token, expiraEmMs }));
    } catch (erro) {
      // Sem armazenamento: a sessão vale só enquanto a página estiver aberta.
    }
  }

  async function entrar(evento) {
    evento.preventDefault();
    prepararSom();
    const botao = $('entrar');
    $('senha-error').textContent = '';
    campoSenha.classList.remove('invalido');
    if (!campoSenha.value) {
      $('senha-error').textContent = 'Digite a senha da equipe.';
      campoSenha.classList.add('invalido');
      campoSenha.focus();
      return;
    }
    botao.disabled = true;
    botao.textContent = 'Entrando…';
    try {
      const { token, expiraEmMs } = await api.chamar('entrar', { senha: campoSenha.value });
      salvarSessao(token, expiraEmMs);
      estado.token = token;
      campoSenha.value = '';
      await abrirPainel();
    } catch (erro) {
      $('senha-error').textContent = erro.message;
      campoSenha.classList.add('invalido');
      campoSenha.select();
    } finally {
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  }

  function encerrar(mensagem) {
    clearInterval(estado.temporizador);
    try { sessionStorage.removeItem(CHAVE_DA_SESSAO); } catch (erro) { /* nada a limpar */ }
    Object.assign(estado, {
      token: null, cadastros: [], ultimoProtocolo: undefined, conhecidos: new Set(), chegaramAgora: new Set(),
    });
    if (detalhe.open) detalhe.close();
    painel.hidden = true;
    avisoNovos.hidden = true;
    telaLogin.hidden = false;
    titulo.textContent = 'Área administrativa';
    subtitulo.hidden = false;
    document.title = 'Área administrativa | Portal Ellos ECM';
    $('senha-error').textContent = mensagem || '';
    campoSenha.focus();
  }

  async function sair() {
    const token = estado.token;
    encerrar('');
    try { await api.chamar('sair', { token }); } catch (erro) { /* a sessão expira sozinha */ }
  }

  /* ===== Carregamento e alertas ===== */

  async function abrirPainel() {
    telaLogin.hidden = true;
    painel.hidden = false;
    titulo.textContent = 'Cadastros recebidos';
    subtitulo.hidden = true;
    atualizarBotaoDeAvisos();
    situacao.textContent = 'Carregando cadastros…';
    try {
      await carregar({ alertar: false });
    } catch (erro) {
      situacao.textContent = `${erro.message}`;
    }
    clearInterval(estado.temporizador);
    estado.temporizador = setInterval(verificarNovos, config.intervaloDeAlertasMs);
  }

  async function carregar({ alertar }) {
    const { colunas, status, cadastros } = await chamar('listar');
    if (filtroStatus.options.length === 1) {
      status.forEach((s) => filtroStatus.add(new Option(s, s)));
      status.forEach((s) => selectStatus.add(new Option(s, s)));
    }

    const chegaram = alertar ? cadastros.filter((c) => !estado.conhecidos.has(c.protocolo)) : [];
    cadastros.forEach((c) => estado.conhecidos.add(c.protocolo));
    chegaram.forEach((c) => estado.chegaramAgora.add(c.protocolo));

    Object.assign(estado, { colunas, cadastros, ultimoProtocolo: cadastros.length ? maisRecente(cadastros) : null });
    desenhar();
    atualizarSituacao();
    if (chegaram.length > 0) avisar(chegaram);
  }

  async function verificarNovos() {
    try {
      const { ultimoProtocolo } = await chamar('resumo');
      if (ultimoProtocolo !== estado.ultimoProtocolo) await carregar({ alertar: true });
      else atualizarSituacao();
    } catch (erro) {
      if (erro.codigo !== 'SESSAO_EXPIRADA') {
        situacao.textContent = `Não foi possível verificar novos cadastros às ${agoraCurto()}: ${erro.message}`;
      }
    }
  }

  function atualizarSituacao() {
    const novos = estado.cadastros.filter((c) => c.status === 'Novo').length;
    const segundos = Math.round(config.intervaloDeAlertasMs / 1000);
    const pendentes = novos === 0 ? 'Nenhum cadastro aguardando análise.'
      : novos === 1 ? '1 cadastro aguardando análise.' : `${novos} cadastros aguardando análise.`;
    situacao.textContent = `${pendentes} Verificado às ${agoraCurto()}; o painel confere novos cadastros a cada ${segundos} segundos.`;
    document.title = `${novos > 0 ? `(${novos}) ` : ''}Cadastros recebidos | Portal Ellos ECM`;
  }

  function avisar(chegaram) {
    const [primeiro] = chegaram;
    $('aviso-texto').textContent = chegaram.length === 1
      ? `Novo cadastro: ${nomeDe(primeiro)} (${primeiro.perfil}), protocolo ${primeiro.protocolo}.`
      : `${chegaram.length} novos cadastros chegaram. Eles estão destacados na lista.`;
    avisoNovos.hidden = false;
    tocarSom();

    if ('Notification' in window && Notification.permission === 'granted') {
      const notificacao = new Notification('Novo cadastro no Portal Ellos', {
        // Sem nome nem CPF: a notificação pode aparecer com a tela bloqueada.
        body: chegaram.length === 1
          ? `${primeiro.protocolo} (${primeiro.perfil})`
          : `${chegaram.length} novos cadastros`,
        tag: 'ellos-novo-cadastro',
      });
      notificacao.onclick = () => { window.focus(); notificacao.close(); };
    }
  }

  function prepararSom() {
    const Contexto = window.AudioContext || window.webkitAudioContext;
    if (!estado.som && Contexto) estado.som = new Contexto();
    if (estado.som && estado.som.state === 'suspended') estado.som.resume();
  }

  function tocarSom() {
    const som = estado.som;
    if (!som || som.state !== 'running') return;
    [880, 1175].forEach((frequencia, i) => {
      const oscilador = som.createOscillator();
      const volume = som.createGain();
      const inicio = som.currentTime + i * 0.18;
      oscilador.frequency.value = frequencia;
      volume.gain.setValueAtTime(0.0001, inicio);
      volume.gain.exponentialRampToValueAtTime(0.2, inicio + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.16);
      oscilador.connect(volume).connect(som.destination);
      oscilador.start(inicio);
      oscilador.stop(inicio + 0.17);
    });
  }

  function atualizarBotaoDeAvisos() {
    if (!('Notification' in window)) {
      botaoAvisos.hidden = true;
      return;
    }
    const permissao = Notification.permission;
    botaoAvisos.disabled = permissao !== 'default';
    botaoAvisos.textContent = permissao === 'granted' ? 'Avisos do navegador ativados'
      : permissao === 'denied' ? 'Avisos bloqueados nas configurações do navegador'
        : 'Ativar avisos do navegador';
  }

  async function ativarAvisos() {
    prepararSom();
    await Notification.requestPermission();
    atualizarBotaoDeAvisos();
  }

  /* ===== Lista ===== */

  function filtrados() {
    const termo = normalizar(busca.value.trim());
    const digitos = busca.value.replace(/\D/g, '');
    return estado.cadastros.filter((c) => {
      if (filtroPerfil.value && c.perfil !== filtroPerfil.value) return false;
      if (filtroStatus.value && c.status !== filtroStatus.value) return false;
      if (!termo) return true;
      const textos = [c.protocolo, nomeDe(c), valorDe(c, 'E-mail'), valorDe(c, 'Número do Contrato'),
        valorDe(c, 'Razão Social'), valorDe(c, 'Secretaria')];
      return textos.some((t) => normalizar(t).includes(termo))
        || (digitos.length >= 3 && valorDe(c, 'CPF').replace(/\D/g, '').includes(digitos));
    });
  }

  function desenhar() {
    const lista = filtrados();
    corpoTabela.replaceChildren(...lista.map(criarLinha));

    const total = estado.cadastros.length;
    $('contagem').textContent = lista.length === total
      ? `${total} ${total === 1 ? 'cadastro' : 'cadastros'}`
      : `${lista.length} de ${total} cadastros`;
    botaoExportar.textContent = `Exportar Excel (${lista.length})`;
    botaoExportar.disabled = lista.length === 0;

    vazio.hidden = lista.length > 0;
    vazio.textContent = total === 0
      ? 'Nenhum cadastro recebido ainda. Quando alguém enviar o formulário, ele aparece aqui.'
      : 'Nenhum cadastro com esses filtros.';
    corpoTabela.parentElement.hidden = lista.length === 0;
  }

  function criarLinha(cadastro) {
    const linha = criar('tr', estado.chegaramAgora.has(cadastro.protocolo) ? 'linha--recente' : '');

    const protocolo = criar('td', 'c-protocolo');
    const botao = criar('button', 'link', cadastro.protocolo);
    botao.type = 'button';
    botao.setAttribute('aria-label', `Abrir cadastro ${cadastro.protocolo} de ${nomeDe(cadastro)}`);
    botao.addEventListener('click', () => abrirDetalhe(cadastro.protocolo));
    protocolo.append(botao);

    const nome = criar('td', 'c-nome', nomeDe(cadastro));
    if (estado.chegaramAgora.has(cadastro.protocolo)) nome.append(' ', criar('span', 'marcador', 'Chegou agora'));

    const status = criar('td', 'c-status');
    status.append(criar('span', classeDoStatus(cadastro.status), cadastro.status));

    linha.append(protocolo, criar('td', 'c-data', formatarData(cadastro.recebidoEm)), nome,
      criar('td', 'c-perfil', cadastro.perfil), status);
    return linha;
  }

  function exportar(lista, arquivo) {
    planilha.baixar(estado.colunas, lista.map((c) => c.valores), arquivo);
  }

  /* ===== Detalhe ===== */

  function abrirDetalhe(protocolo) {
    const cadastro = estado.cadastros.find((c) => c.protocolo === protocolo);
    if (!cadastro) return;
    estado.aberto = cadastro;
    if (estado.chegaramAgora.delete(protocolo)) desenhar();

    $('detalhe-nome').textContent = nomeDe(cadastro);
    $('detalhe-resumo').textContent = `${cadastro.perfil}, protocolo ${cadastro.protocolo}, recebido em ${formatarData(cadastro.recebidoEm)}`;
    const campos = estado.colunas.flatMap((coluna, i) => {
      const valor = (cadastro.valores[i] || '').trim();
      return valor ? [criar('dt', '', coluna), criar('dd', '', valor)] : [];
    });
    $('detalhe-campos').replaceChildren(...campos);
    selectStatus.value = cadastro.status;
    campoObservacao.value = cadastro.observacao;
    mostrarMensagem(avisoDetalhe, '', 'sucesso');
    detalhe.showModal();
  }

  async function salvarStatus(evento) {
    evento.preventDefault();
    const cadastro = estado.aberto;
    const botao = evento.submitter || $('salvar-status');
    botao.disabled = true;
    try {
      const { atualizadoEm } = await chamar('atualizarStatus', {
        protocolo: cadastro.protocolo, status: selectStatus.value, observacao: campoObservacao.value,
      });
      Object.assign(cadastro, { status: selectStatus.value, observacao: campoObservacao.value.trim(), atualizadoEm });
      mostrarMensagem(avisoDetalhe, `Status salvo: ${cadastro.status}.`, 'sucesso');
      desenhar();
      atualizarSituacao();
    } catch (erro) {
      mostrarMensagem(avisoDetalhe, erro.message, 'erro');
    } finally {
      botao.disabled = false;
    }
  }

  async function excluirAberto() {
    const cadastro = estado.aberto;
    const confirmado = window.confirm(
      `Excluir o cadastro ${cadastro.protocolo} de ${nomeDe(cadastro)}? Ele será apagado da planilha e não poderá ser recuperado.`,
    );
    if (!confirmado) return;
    try {
      await chamar('excluir', { protocolo: cadastro.protocolo });
      estado.cadastros = estado.cadastros.filter((c) => c !== cadastro);
      estado.ultimoProtocolo = estado.cadastros.length ? maisRecente(estado.cadastros) : null;
      detalhe.close();
      desenhar();
      atualizarSituacao();
    } catch (erro) {
      mostrarMensagem(avisoDetalhe, erro.message, 'erro');
    }
  }

  /* ===== Inicialização ===== */

  formLogin.addEventListener('submit', entrar);
  $('sair').addEventListener('click', sair);
  botaoAvisos.addEventListener('click', ativarAvisos);
  $('fechar-aviso').addEventListener('click', () => { avisoNovos.hidden = true; });
  [filtroPerfil, filtroStatus].forEach((filtro) => filtro.addEventListener('change', desenhar));
  busca.addEventListener('input', desenhar);
  botaoExportar.addEventListener('click', () => exportar(filtrados(), planilha.nomeDoArquivo('cadastros_portal_ellos')));
  $('form-status').addEventListener('submit', salvarStatus);
  $('baixar-um').addEventListener('click', () => exportar([estado.aberto], `cadastro_usuario_${estado.aberto.protocolo}.xlsx`));
  $('excluir').addEventListener('click', excluirAberto);
  $('fechar-detalhe').addEventListener('click', () => detalhe.close());
  // O navegador só libera som depois de um clique na página.
  document.addEventListener('pointerdown', prepararSom);

  estado.token = lerSessaoSalva();
  if (estado.token) abrirPainel();
  else campoSenha.focus();
})();
