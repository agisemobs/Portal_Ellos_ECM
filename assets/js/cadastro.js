/** Comportamento das páginas de cadastro: máscaras, validação, busca de CEP e envio para a equipe. */
(function () {
  'use strict';

  const { validadores, mascaras, cep: servicoCep, api } = window.Ellos;

  const MASCARA_POR_CAMPO = {
    cpf: mascaras.cpf,
    rg: mascaras.rg,
    cep: mascaras.cep,
    cepEmpresa: mascaras.cep,
    telefone: mascaras.telefone,
    telefoneEmpresa: mascaras.telefone,
  };

  const ENDERECO_POR_CEP = { cep: 'endereco', cepEmpresa: 'enderecoEmpresaCompleto' };

  const formulario = document.getElementById('cadastroForm');
  const { perfil } = formulario.dataset;
  const status = document.getElementById('status');
  const botaoEnviar = document.getElementById('enviar');
  const confirmacao = document.getElementById('confirmacao');
  const armadilha = document.getElementById('site');
  let inicioDoPreenchimento = Date.now();
  const grupoOutroRegistro = document.getElementById('outroRegistroGroup');
  const campo = (nome) => formulario.elements[nome];
  const ultimoCepConsultado = {};

  /* ----- Mensagens ----- */

  function mostrarErro(nome, mensagem) {
    const aviso = document.getElementById(`${nome}-error`);
    if (aviso) aviso.textContent = mensagem;
  }

  function marcarCampo(elemento, mensagem) {
    mostrarErro(elemento.name, mensagem);
    elemento.classList.toggle('invalido', Boolean(mensagem));
    elemento.classList.toggle('valido', !mensagem && elemento.value.trim() !== '');
    elemento.setAttribute('aria-invalid', String(Boolean(mensagem)));
  }

  function mostrarStatus(mensagem, tipo) {
    status.textContent = mensagem;
    status.className = `status status--${tipo}`;
    status.hidden = !mensagem;
  }

  /* ----- Digitação ----- */

  function aplicarMascara(elemento, mascara) {
    const digitosAntesDoCursor = elemento.value.slice(0, elemento.selectionStart).replace(/\D/g, '').length;
    const noFinal = elemento.selectionStart === elemento.value.length;
    elemento.value = mascara(elemento.value);
    if (noFinal) return;

    let posicao = 0;
    for (let vistos = 0; posicao < elemento.value.length && vistos < digitosAntesDoCursor; posicao++) {
      if (/\d/.test(elemento.value[posicao])) vistos++;
    }
    elemento.setSelectionRange(posicao, posicao);
  }

  function converterParaMaiusculas(elemento) {
    const cursor = elemento.selectionStart;
    elemento.value = elemento.value.toUpperCase();
    elemento.setSelectionRange(cursor, cursor);
  }

  function aoDigitar({ target }) {
    const mascara = MASCARA_POR_CAMPO[target.name];
    if (mascara) aplicarMascara(target, mascara);
    else if (target.type === 'text') converterParaMaiusculas(target);

    if (target.type === 'radio' || target.type === 'checkbox') validarGrupo(target.name);
    // O erro só aparece ao sair do campo; durante a digitação, apenas some quando corrigido.
    else if (target.classList.contains('invalido')) validarElemento(target);
  }

  /* ----- Validação ----- */

  function validarElemento(elemento) {
    const mensagem = validadores.validarCampo(elemento.name, elemento.value, elemento.required);
    marcarCampo(elemento, mensagem);
    return !mensagem;
  }

  function validarGrupo(nome) {
    const opcoes = [...formulario.querySelectorAll(`input[name="${nome}"]`)];
    const preenchido = opcoes.length === 0 || opcoes.some((opcao) => opcao.checked);
    const mensagem = nome === 'atividades' ? 'Selecione pelo menos uma atividade' : 'Selecione uma opção';
    mostrarErro(nome, preenchido ? '' : mensagem);
    return preenchido;
  }

  const camposDeTexto = () => [...formulario.querySelectorAll('input, select')]
    .filter((e) => e.type !== 'radio' && e.type !== 'checkbox');

  /** Valida tudo e devolve os elementos com erro, na ordem em que aparecem na página. */
  function encontrarErros() {
    const erros = camposDeTexto().filter((elemento) => !validarElemento(elemento));
    ['rtPrincipal', 'atividades'].forEach((nome) => {
      if (!validarGrupo(nome)) erros.push(formulario.querySelector(`input[name="${nome}"]`));
    });
    return erros.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  }

  /* ----- CEP ----- */

  async function preencherEndereco(campoCep) {
    const nome = campoCep.name;
    const cepDigitado = campoCep.value;
    const endereco = campo(ENDERECO_POR_CEP[nome]);
    if (!validarElemento(campoCep) || !cepDigitado || ultimoCepConsultado[nome] === cepDigitado) return;

    ultimoCepConsultado[nome] = cepDigitado;
    // Preserva o endereço digitado à mão após uma busca que falhou.
    if (endereco.readOnly) endereco.value = '';
    endereco.placeholder = 'Buscando endereço…';
    let resultado;
    let aviso = '';
    try {
      resultado = await servicoCep.buscarEndereco(cepDigitado);
      if (resultado === null) aviso = 'CEP não encontrado. Confira o número ou digite o endereço abaixo.';
    } catch (erro) {
      console.error('Erro ao buscar CEP:', erro);
      aviso = 'Não foi possível buscar o CEP. Digite o endereço abaixo.';
    }

    // Ignora a resposta se o CEP mudou ou o formulário foi limpo durante a consulta.
    if (campoCep.value !== cepDigitado || ultimoCepConsultado[nome] !== cepDigitado) return;

    // Se a busca falhar, libera o campo para que o cadastro não fique sem endereço.
    endereco.readOnly = !aviso;
    endereco.placeholder = aviso ? 'Rua, bairro, cidade - UF' : 'Preenchido automaticamente pelo CEP';
    if (aviso) {
      mostrarErro(nome, aviso);
      delete ultimoCepConsultado[nome];
    } else {
      endereco.value = resultado;
    }
  }

  /* ----- Ações ----- */

  function atualizarOutroRegistro() {
    const visivel = campo('tipoRegistro').value === 'OUTRO';
    grupoOutroRegistro.hidden = !visivel;
    campo('outroRegistro').required = visivel;
    if (!visivel) {
      campo('outroRegistro').value = '';
      marcarCampo(campo('outroRegistro'), '');
    }
  }

  function coletarDados() {
    const dados = Object.fromEntries(new FormData(formulario));
    dados.atividades = new FormData(formulario).getAll('atividades');
    return dados;
  }

  /** Marca os erros apontados pelo servidor, que confere tudo de novo. */
  function marcarErrosDoServidor(erros) {
    const elementos = Object.entries(erros).map(([nome, mensagem]) => {
      const elemento = campo(nome);
      if (elemento instanceof HTMLElement) {
        marcarCampo(elemento, mensagem);
        return elemento;
      }
      mostrarErro(nome, mensagem);
      return formulario.querySelector(`[name="${nome}"]`);
    }).filter(Boolean);
    mostrarStatus('Há campos com erro. Corrija os campos marcados e envie de novo.', 'erro');
    if (elementos[0]) {
      elementos[0].focus({ preventScroll: true });
      elementos[0].scrollIntoView({ block: 'center' });
    }
  }

  function mostrarConfirmacao(protocolo) {
    limparFormulario({ perguntar: false });
    document.getElementById('protocolo').textContent = protocolo;
    formulario.hidden = true;
    confirmacao.hidden = false;
    confirmacao.focus();
    window.scrollTo(0, 0);
  }

  async function enviarCadastro(evento) {
    evento.preventDefault();
    if (botaoEnviar.disabled) return;

    const erros = encontrarErros();
    if (erros.length > 0) {
      mostrarStatus(erros.length === 1
        ? 'Falta corrigir 1 campo antes de enviar.'
        : `Falta corrigir ${erros.length} campos antes de enviar.`, 'erro');
      erros[0].focus({ preventScroll: true });
      erros[0].scrollIntoView({ block: 'center' });
      return;
    }

    botaoEnviar.disabled = true;
    botaoEnviar.textContent = 'Enviando…';
    mostrarStatus('', 'sucesso');
    try {
      const { protocolo } = await api.chamar('enviarCadastro', {
        perfil,
        dados: coletarDados(),
        site: armadilha.value,
        preenchidoEmMs: Date.now() - inicioDoPreenchimento,
      });
      mostrarConfirmacao(protocolo);
    } catch (erro) {
      if (erro.codigo === 'DADOS_INVALIDOS' && erro.detalhes) marcarErrosDoServidor(erro.detalhes);
      else mostrarStatus(`${erro.message} Seus dados continuam preenchidos.`, 'erro');
    } finally {
      botaoEnviar.disabled = false;
      botaoEnviar.textContent = 'Enviar cadastro';
    }
  }

  function novoCadastro() {
    confirmacao.hidden = true;
    formulario.hidden = false;
    inicioDoPreenchimento = Date.now();
    campo('nomeCompleto').focus();
  }

  function limparFormulario({ perguntar = true } = {}) {
    if (perguntar && !window.confirm('Apagar tudo o que foi preenchido?')) return;
    formulario.reset();
    camposDeTexto().forEach((elemento) => {
      elemento.classList.remove('valido', 'invalido');
      elemento.removeAttribute('aria-invalid');
    });
    formulario.querySelectorAll('.erro').forEach((aviso) => { aviso.textContent = ''; });
    Object.entries(ENDERECO_POR_CEP).forEach(([nomeCep, nomeEndereco]) => {
      delete ultimoCepConsultado[nomeCep];
      const endereco = campo(nomeEndereco);
      if (!endereco) return;
      endereco.readOnly = true;
      endereco.placeholder = 'Preenchido automaticamente pelo CEP';
    });
    atualizarOutroRegistro();
    mostrarStatus('', 'sucesso');
  }

  /* ----- Inicialização ----- */

  formulario.addEventListener('input', aoDigitar);
  formulario.addEventListener('focusout', ({ target }) => {
    if (target.name in ENDERECO_POR_CEP) preencherEndereco(target);
    else if (camposDeTexto().includes(target)) validarElemento(target);
  });
  campo('tipoRegistro').addEventListener('change', atualizarOutroRegistro);
  formulario.addEventListener('submit', enviarCadastro);
  document.getElementById('limpar').addEventListener('click', () => limparFormulario());
  document.getElementById('novo-cadastro').addEventListener('click', novoCadastro);
  // Alguns navegadores restauram os valores ao voltar para a página.
  window.addEventListener('pageshow', atualizarOutroRegistro);
})();
