/** Monta a lista de tutoriais do perfil indicado em data-perfil. */
(function () {
  'use strict';

  const lista = document.getElementById('lista-tutoriais');
  const { perfil } = lista.dataset;

  function criar(tag, classe, texto) {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto) elemento.textContent = texto;
    return elemento;
  }

  function formatarTamanho(bytes) {
    const megabytes = bytes / 1e6;
    return megabytes >= 1
      ? `${megabytes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
      : `${Math.round(bytes / 1e3)} KB`;
  }

  function criarLink(classe, texto, endereco, titulo) {
    const link = criar('a', classe, texto);
    link.href = endereco;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', `${texto}: ${titulo}`);
    return link;
  }

  function criarItem({ titulo, arquivo, paginas, bytes, nota, obrigatorio }) {
    const endereco = `../documentos/${perfil}/${arquivo}`;
    const item = criar('li', 'tutorial');

    const texto = criar('div');
    const nome = criar('h3', 'tutorial__titulo', titulo);
    if (obrigatorio) nome.append(' ', criar('span', 'selo', 'Obrigatório'));
    const detalhes = [nota, `${paginas} páginas`, formatarTamanho(bytes)].filter(Boolean).join(', ');
    texto.append(nome, criar('p', 'tutorial__detalhes', detalhes));

    const baixar = criarLink('botao botao--principal', 'Baixar PDF', endereco, titulo);
    baixar.download = arquivo;
    const acoes = criar('div', 'tutorial__acoes');
    acoes.append(baixar, criarLink('botao', 'Abrir', endereco, titulo));

    item.append(texto, acoes);
    return item;
  }

  window.Ellos.tutoriais[perfil].forEach(({ assunto, itens }) => {
    const secao = criar('section', 'secao');
    const ul = criar('ul', 'tutoriais');
    ul.append(...itens.map(criarItem));
    secao.append(criar('h2', 'secao__titulo', assunto), ul);
    lista.append(secao);
  });
})();
