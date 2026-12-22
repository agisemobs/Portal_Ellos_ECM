# Portal Ellos ECM

Cadastro de usuários e tutoriais do Sistema Ellos ECM, gestão de obras da Prefeitura de Contagem.

- **Site público** (GitHub Pages): escolha de perfil, formulários de cadastro e tutoriais em PDF.
- **Área admin** (`/admin/`): a equipe AGI/Semobs entra com senha, vê os cadastros recebidos, muda o status e exporta Excel.
- **Backend** (Google Apps Script): recebe os cadastros, grava numa planilha Google da equipe e envia os alertas.

```
Usuário preenche o formulário ──► Apps Script ──► Planilha "Cadastros"
                                       │
                                       ├──► e-mail para a equipe
                                       └──► WhatsApp (opcional)

Equipe abre /admin/ ──► senha ──► lista, alerta na tela, status, Excel
```

O GitHub só hospeda páginas e não guarda dados. Por isso os cadastros ficam na planilha Google, que nunca é pública. O site só lê e grava por meio do Apps Script, e o painel só funciona com a senha.

## Instalação do backend (uma vez, cerca de 20 minutos)

Use a conta Google da equipe (ex.: agi.semobs@gmail.com). Os dados ficam nessa conta.

1. **Crie a planilha.** No Google Drive, crie uma planilha em branco chamada "Portal Ellos - Cadastros".
2. **Abra o Apps Script.** Na planilha: Extensões > Apps Script.
3. **Copie os arquivos.** No editor, crie um arquivo de script para cada `.gs` da pasta `apps-script/` (mesmos nomes) e cole o conteúdo. Em Configurações do projeto, marque "Mostrar arquivo de manifesto appsscript.json no editor" e substitua o conteúdo dele pelo de `apps-script/appsscript.json`.
   *Alternativa:* com o [clasp](https://github.com/google/clasp), rode `clasp push` dentro de `apps-script/`.
4. **Crie as abas.** No editor, escolha a função `instalar` e clique em Executar. Autorize o acesso quando o Google pedir.
5. **Defina a senha do painel.** Em Configurações do projeto > Propriedades do script, crie `NOVA_SENHA` com a senha da equipe (mínimo de 10 caracteres). Depois rode a função `configurarSenha`. Ela guarda só uma versão embaralhada (hash) e apaga o texto da senha.
6. **Configure os alertas** nas Propriedades do script (tabela abaixo) e rode `testarAlertas` para conferir.
7. **Publique o App da Web.** Implantar > Nova implantação > Tipo: App da Web. Executar como: **Eu**. Quem pode acessar: **Qualquer pessoa**. Copie o endereço que termina em `/exec`.
8. **Ligue o site ao backend.** Cole o endereço em `enderecoApi` no arquivo `assets/js/config.js` e envie a alteração para o GitHub.

"Qualquer pessoa" é necessário para que o público envie o formulário sem conta Google. Mesmo assim, ninguém lê os cadastros sem a senha.

**Ao alterar o `Codigo.gs` depois:** Implantar > Gerenciar implantações > editar > Versão: Nova versão. Assim o endereço `/exec` continua o mesmo.

### Propriedades do script

| Propriedade | Para quê | Exemplo |
|---|---|---|
| `NOVA_SENHA` | Senha do painel; apagada ao rodar `configurarSenha` | |
| `EMAILS_ALERTA` | Quem recebe o e-mail de novo cadastro (separe por vírgula) | `agi.semobs@gmail.com, fulano@contagem.mg.gov.br` |
| `URL_PAINEL` | Link do painel incluído no e-mail | `https://usuario.github.io/portal-ellos/admin/` |
| `WHATSAPP_TOKEN` | Token permanente da API do WhatsApp | |
| `WHATSAPP_ID_NUMERO` | ID do número de telefone remetente (no painel da Meta) | |
| `WHATSAPP_DESTINOS` | Números que recebem o alerta (separe por vírgula) | `5531992799029` |
| `WHATSAPP_MODELO` | Nome do modelo aprovado (padrão `novo_cadastro_portal`) | |
| `WHATSAPP_IDIOMA` | Idioma do modelo (padrão `pt_BR`) | |
| `WHATSAPP_VERSAO_API` | Versão da API da Meta (padrão `v26.0`) | |

Canais sem propriedades configuradas são ignorados.

### Alerta por WhatsApp

O WhatsApp só permite envio automático pela API oficial da Meta (WhatsApp Business Platform):

1. Crie um app em developers.facebook.com com o produto WhatsApp e cadastre um número remetente. Esse número não pode estar em uso no WhatsApp comum.
2. Crie um **usuário do sistema** no Gerenciador de Negócios e gere um token permanente com a permissão `whatsapp_business_messaging`.
3. Crie um modelo de mensagem da categoria **Utilidade**, chamado `novo_cadastro_portal`, em português (Brasil), com o texto:
   `Novo cadastro {{1}} recebido no Portal Ellos ECM (perfil {{2}}). Acesse o painel para analisar.`
4. Depois da aprovação do modelo, preencha as propriedades `WHATSAPP_*`.

A Meta cobra por mensagem de modelo, com preços na página oficial dela. A mensagem leva só o protocolo e o perfil; nenhum dado pessoal sai do Google. Se o WhatsApp falhar, o cadastro é salvo mesmo assim e a falha aparece na aba "Registro".

## Publicação do site (GitHub Pages)

1. Envie esta pasta para um repositório no GitHub (branch `main`).
2. Em Settings > Pages, em "Source", escolha **GitHub Actions**.
3. A cada push, o GitHub roda os testes e, se passarem, publica o site. As pastas `testes/`, `apps-script/` e `ferramentas/` não são publicadas.

A área admin fica em `https://<usuário>.github.io/<repositório>/admin/`. Em todas as páginas, o botão **Área administrativa** no rodapé leva até ela. A página não aparece em buscadores, e sem a senha ninguém vê os cadastros.

## Como funciona o painel

- Mostra os cadastros, do mais recente para o mais antigo, com filtros por perfil, status e busca por nome, CPF, protocolo, contrato ou empresa.
- A cada 30 segundos verifica se chegaram novos cadastros. Quando chega um, exibe um aviso na página, toca um som, mostra o número no título da aba e, se os avisos do navegador estiverem ativados, envia uma notificação ao sistema. Os avisos na tela só funcionam com o painel aberto; com ele fechado, a equipe recebe o e-mail e o WhatsApp.
- Status: Novo, Em análise, Cadastrado no sistema, Recusado. Cada mudança fica registrada na aba "Registro".
- "Exportar Excel" gera o arquivo com as mesmas 23 colunas do formulário anterior.
- A sessão dura até 6 horas ou até clicar em Sair. Após 10 senhas erradas, o login fica bloqueado por 15 minutos.

**Trocar a senha** (por exemplo, quando alguém sai da equipe): crie `NOVA_SENHA` de novo e rode `configurarSenha`. Todas as sessões abertas são encerradas.

## Testar no computador

Requer Node.js 20 ou mais recente, sem dependências para instalar.

```
npm test        # testes automatizados (regras, backend, links, PDFs)
npm run local   # site + backend simulado em http://localhost:8080
```

Em `npm run local`, o painel fica em http://localhost:8080/admin/ com a senha `senha-local-123`. Os dados ficam só na memória e os e-mails aparecem no terminal.

## Estrutura

```
index.html                    Escolha do perfil
paginas/                      Cadastro e tutoriais de cada perfil
admin/index.html              Área administrativa
documentos/                   PDFs dos tutoriais
assets/css/estilos.css        Folha de estilos única
assets/js/
  config.js                   Endereço do backend (edite após instalar)
  api.js                      Comunicação com o backend
  validadores.js        ┐
  regras-cadastro.js    ├─    Compartilhados com o Apps Script
  planilha.js           ┘
  mascaras.js, cep.js         Digitação e busca de endereço
  cadastro.js                 Formulário de cadastro
  admin.js                    Painel
  dados-tutoriais.js          Catálogo de tutoriais
apps-script/                  Backend (Google Apps Script)
ferramentas/                  Servidor local e sincronização com o Apps Script
testes/                       Testes automatizados
```

## Tarefas comuns

**Mudar uma regra de validação ou coluna do Excel:** edite o arquivo em `assets/js/`, rode `npm run sincronizar` para atualizar as cópias em `apps-script/`, copie os arquivos alterados para o editor do Apps Script e publique uma nova versão. Se esquecer de sincronizar, os testes avisam.

**Publicar um tutorial:** coloque o PDF em `documentos/contratada` ou `documentos/contratante`, acrescente um item em `assets/js/dados-tutoriais.js` e rode os testes.

**Alterar o cabeçalho ou o rodapé:** faça a mesma mudança em todas as páginas `.html`. Os testes avisam se alguma ficar diferente.

## Identidade visual

O portal usa a mesma identidade do Portal da Transparência de Contagem. A paleta vem do brasão, e todo o tema está nas variáveis do início de `assets/css/estilos.css`.

| Variável | Cor | Uso |
|---|---|---|
| `--roxo` | `#662D7D` | Cor principal: menu, botões e títulos |
| `--teal` / `--teal-esc` | `#69B5C9` / `#1F7289` | Destaques e rodapé / textos em azul-turquesa |
| `--amarelo` | `#EEC532` | Item ativo do menu, cadastros novos e alertas |
| `--azul` / `--azul-esc` | `#4878B8` / `#2F5F9E` | Foco do teclado / links |
| `--grafite` | `#272425` | Texto |

- **Faixa do topo:** as quatro cores formam a faixa superior.
- **Ilustração de Contagem:** `assets/img/ilustracao-contagem.jpg` é a imagem de fundo da abertura e do título de cada página.
- **Logotipo:** fica em `assets/img/logo-contagem.png`. Para trocar, substitua o arquivo mantendo o nome.
- **Fonte:** é a do sistema operacional, sem download, como no Portal da Transparência.
- **Contraste:** os pares de cor de texto e fundo seguem o contraste mínimo de acessibilidade (AA).

## Segurança e dados pessoais (LGPD)

- Os cadastros ficam só na planilha da conta da equipe. Não compartilhe essa planilha fora da equipe.
- O servidor confere todos os campos de novo, descarta campos desconhecidos e grava tudo como texto, para que nenhum valor vire fórmula.
- O e-mail de alerta não leva CPF, RG nem endereço; o WhatsApp leva só protocolo e perfil.
- A senha é guardada como hash com sal; o texto da senha nunca fica salvo.
- Proteção contra robôs: campo invisível, tempo mínimo de preenchimento e limite de 100 envios por hora.
- O repositório não contém nenhum segredo: o endereço `/exec` pode ser público.
- Um pedido de exclusão de dados é atendido com o botão "Excluir cadastro" no painel.

**Limites da senha compartilhada:** o registro mostra quando cada ação aconteceu, mas não quem a fez. Troque a senha sempre que alguém deixar a equipe.

**Cotas do Google (conta gratuita):** cerca de 100 e-mails de alerta por dia. Acima disso, os alertas por e-mail falham (o cadastro é salvo mesmo assim). Com uma conta Google Workspace, o limite sobe.

## Créditos

Desenvolvido por Bruna Braga, Equipe AGI – Assessoria de Gestão e Inovação, Semobs, 2026.
