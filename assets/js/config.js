/**
 * Configuração do site.
 *
 * enderecoApi: endereço do "App da Web" do Google Apps Script, que termina em /exec
 * (veja "Instalação do backend" no README). Não é segredo: qualquer visitante
 * consegue vê-lo. O que protege os dados é a senha do painel, conferida no servidor.
 */
window.Ellos = Object.assign(window.Ellos || {}, {
  config: {
    enderecoApi: '',
    intervaloDeAlertasMs: 30000,
  },
});
