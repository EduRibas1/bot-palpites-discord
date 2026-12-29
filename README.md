# Palpites da Live (bot de Discord)

Bot de Discord para enquetes de palpite antes das lives. Feito para o servidor Lobby dos Carecas, a comunidade das lives do Edu Ribas, e pode ser usado em qualquer servidor preenchendo o arquivo `.env`.

Cada pessoa vota clicando em um botão, quem acerta ganha 1 ponto e o ranking é mensal. Os pontos são só de zoeira e não valem prêmio em dinheiro.

## Recursos

- Palpites com 2 a 5 opções, respondidos por botões. Dá para trocar o voto até a votação fechar.
- Enquanto a votação está aberta, aparece só o total de votos; a divisão por opção só sai junto com o resultado.
- Fechamento automático opcional (de 1 a 720 minutos), retomado se o bot for reiniciado.
- Ranking mensal (top 10, mais a sua posição), com desempate por quem pontuou primeiro. O mês segue o horário de Brasília.
- Anúncio do campeão e do top 3 do mês anterior. O bot verifica ao ligar e a cada 30 minutos, e espera os palpites pendentes daquele mês terem resultado.
- As mensagens do bot não notificam ninguém.
- Dados em um arquivo JSON local, sem banco de dados.
- Trava de instância única: uma segunda cópia do bot fecha sozinha.
- No Windows, atalhos `.bat` e um script para ligar e desligar o bot junto com o OBS.

## Tecnologias

- Node.js 20 ou mais novo (ES Modules)
- [discord.js](https://discord.js.org) 14
- [dotenv](https://github.com/motdotla/dotenv)
- Testes com o `node:test`, que já vem no Node.js

## Instalação rápida

Para quem já conhece Node.js e o Discord Developer Portal:

```bash
npm install
cp .env.example .env    # preencha as 4 variáveis
npm run registrar       # registra os comandos no servidor
npm start
```

Se você nunca fez isso, siga o [passo a passo completo](#passo-a-passo-para-colocar-o-bot-no-ar).

| Variável | O que é |
| --- | --- |
| `DISCORD_TOKEN` | Token do bot |
| `CLIENT_ID` | Application ID do bot |
| `GUILD_ID` | ID do seu servidor |
| `PALPITES_CHANNEL_ID` | ID do canal onde os palpites são postados |

## Comandos

Comandos de staff (só para quem tem a permissão "Gerenciar mensagens"):

| Comando | O que faz |
| --- | --- |
| `/palpite criar` | Cria um palpite no canal de palpites. Campos: `pergunta` (5 a 200 caracteres), `opcoes` (2 a 5, separadas por `;`, até 80 caracteres cada) e `fecha_em_minutos` (opcional) |
| `/palpite fechar` | Encerra a votação |
| `/palpite resultado` | Informa a `opcao` certa (1 a 5), dá o ponto a quem acertou e posta o resultado no canal |
| `/palpite cancelar` | Cancela o palpite sem dar pontos |

`fechar`, `resultado` e `cancelar` aceitam o campo `id`. Sem ele, o bot usa o palpite mais recente em que a ação faz sentido.

Comandos para todos:

| Comando | O que faz |
| --- | --- |
| `/ranking` | Mostra o top 10 do mês. Para ver outro mês, preencha `mes` no formato `MM/AAAA` |
| `/meuspontos` | Mostra seus pontos e sua posição no mês. Só você vê a resposta |

Exemplo de `/palpite criar`:

- `pergunta`: O Edu morre nos primeiros 10 minutos?
- `opcoes`: Sim;Não
- `fecha_em_minutos`: 15

## Testes

```bash
npm test
```

Cobrem as regras de votação, apuração, ranking, virada do mês, fuso horário e a trava de instância única.

## Estrutura

```
src/
  index.js      cliente do Discord, interações e temporizadores
  logic.js      regras do jogo (sem discord.js, testável)
  commands.js   definição dos comandos
  render.js     embeds e botões
  store.js      leitura e gravação do JSON
  time.js       datas no horário de Brasília
  config.js     leitura do .env
  instance.js   trava de instância única
  register.js   registro dos comandos no servidor
test/                     testes automatizados
iniciar.bat               liga o bot (Windows)
registrar-comandos.bat    registra os comandos (Windows)
ligar-bot-oculto.vbs      liga o bot sem janela
obs-palpites-bot.lua      liga e desliga o bot junto com o OBS
data/                     criada ao rodar; guarda pontos e registro (fora do git)
```

## Passo a passo para colocar o bot no ar

### 1. Instalar o Node.js

1. Acesse https://nodejs.org.
2. Baixe a versão **LTS** (a recomendada).
3. Instale clicando em "Next" até o fim, mantendo as opções padrão.
4. Se os arquivos `.bat` reclamarem que o Node.js não está instalado, reinicie o computador e tente de novo.

### 2. Criar o bot no Discord Developer Portal

1. Acesse https://discord.com/developers/applications e entre com sua conta do Discord.
2. Clique em **New Application** e dê um nome ao bot (por exemplo, **Palpites dos Carecas**).
3. Copie o **Application ID** que aparece na página. Ele vai no `.env` como `CLIENT_ID`.
4. No menu da esquerda, clique em **Bot**.
5. Clique em **Reset Token**, confirme e copie o token. Ele vai no `.env` como `DISCORD_TOKEN`. O token aparece só uma vez.
6. Não precisa ligar nenhuma opção de "Privileged Gateway Intents" nessa mesma tela. Deixe todas desligadas.

> **ATENÇÃO: o token é como a senha do bot.**
> Nunca mande para ninguém e nunca poste em lugar nenhum: nem no chat, nem em print, nem no Discord, nem no GitHub.
> Se ele vazar, volte nessa mesma tela e clique em **Reset Token** de novo. O token antigo deixa de funcionar.

### 3. Convidar o bot para o servidor

1. Monte o link abaixo trocando `SEU_CLIENT_ID` pelo Application ID que você copiou no passo 2:

   ```
   https://discord.com/oauth2/authorize?client_id=SEU_CLIENT_ID&scope=bot%20applications.commands&permissions=2147568640
   ```

   O número `2147568640` já é a soma das permissões do bot: Ver canal, Enviar mensagens, Inserir links, Ler histórico de mensagens e Usar comandos de aplicação.

2. Abra o link no navegador, escolha o seu servidor e clique em **Autorizar**.

### 4. Configurar o arquivo `.env`

1. Na pasta do bot, copie o arquivo `.env.example` e renomeie a cópia para `.env`.
   - Se o Windows não deixar criar um arquivo que começa com ponto, abra o Bloco de Notas, cole o conteúdo do `.env.example` e salve com o nome `.env` e o tipo "Todos os arquivos".
2. Abra o `.env` no Bloco de Notas.
3. Preencha `DISCORD_TOKEN` com o token e `CLIENT_ID` com o Application ID. Escreva logo depois do sinal `=`, sem espaços.
4. Para pegar os outros dois: no Discord, abra **Configurações de usuário** → **Avançado** e ligue o **Modo desenvolvedor**. Depois:
   - clique com o botão direito no ícone do servidor → **Copiar ID do servidor** e cole em `GUILD_ID`;
   - clique com o botão direito no canal dos palpites → **Copiar ID do canal** e cole em `PALPITES_CHANNEL_ID`.
5. Salve com Ctrl+S e feche o arquivo.

### 5. Ligar o bot

1. Dê dois cliques em **registrar-comandos.bat**. Faça isso só na primeira vez, ou quando os comandos mudarem. Quando aparecer a mensagem de fim, aperte uma tecla para fechar a janela.
2. Dê dois cliques em **iniciar.bat**. Na primeira vez ele instala sozinho as dependências, o que pode levar alguns minutos.
3. A janela precisa ficar aberta enquanto o bot estiver ligado. Fechar a janela desliga o bot.
4. Dica: abra o **iniciar.bat** uns minutos antes da live.

## Ligar junto com o OBS (automático)

> **Importante:** deixe a pasta do bot num caminho **sem acentos**, por exemplo `C:\palpites-bot`. Se ela ficar na "Área de Trabalho" ou em "Documentos\Músicas", o script do OBS não consegue achar os arquivos por causa do acento.

1. Rode o **iniciar.bat** pelo menos uma vez antes, para instalar as dependências e testar se o bot liga.
2. Feche o bot (feche a janela do iniciar.bat).
3. No OBS, abra o menu **Ferramentas** → **Scripts**.
4. Clique no botão **+** e escolha o arquivo **obs-palpites-bot.lua**, que está dentro da pasta do bot.

A partir daí, o bot liga escondido quando você abre o OBS e desliga quando você fecha o OBS. Uma janela preta pode piscar por um instante ao abrir o OBS: é normal. O registro do que acontece fica em `data\bot.log`. Não precisa mais abrir o iniciar.bat. Se você abrir com o OBS já aberto, a segunda cópia fecha sozinha (mas lembre que, ao fechar o OBS, o bot desliga junto).

Se o bot não ligar, abra o arquivo `data\bot.log` para ver o motivo. O Node.js precisa estar instalado (passo 1 do passo a passo acima).

## Problemas comuns

- **"Faltou configurar no arquivo .env: ..."**: o nome que aparece depois dos dois-pontos é a variável vazia. Abra o `.env`, preencha esse campo e salve.
- **"O Node.js não está instalado"**: faça o passo 1 e reinicie o computador.
- **Os comandos (`/palpite`, `/ranking`, `/meuspontos`) não aparecem no Discord**:
  1. Rode o **registrar-comandos.bat** de novo.
  2. Espere cerca de 1 minuto.
  3. Feche e abra o Discord.
- **O bot não posta no canal de palpites**: dê a permissão de **Enviar mensagens** para o bot nesse canal. Abra as configurações do canal, vá em **Permissões**, adicione o bot e ative **Enviar mensagens**.
- **Onde ficam os dados**: na pasta `data/`, dentro da pasta do bot, no arquivo `palpites.json`. Ele guarda todas as enquetes e todos os pontos. Para fazer backup, desligue o bot e copie o `palpites.json` para outro lugar, como um pendrive ou a nuvem. Não apague a pasta `data/` se quiser manter o histórico do ranking.
