<p align="center">
  <img src="web/src/assets/valbot-mark.png" width="88" alt="">
</p>

<h1 align="center">VALBOT</h1>

<p align="center">
  Sua loja do Valorant, suas favoritas e suas partidas num site só.
  <br><br>
  <a href="https://valbot.vinivent.dev"><b>Abrir o VALBOT</b></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/vinivent/valbot/releases/latest"><b>Baixar a extensão</b></a>
</p>

<br>

## O que tem

- **Loja do dia**: as 4 skins, o pacote em destaque, o Mercado Noturno e a contagem até a loja virar.
- **Favoritas**: marque as skins que você quer e veja na hora quando uma cair na sua loja.
- **Coleção**: tudo o que você já tem, separado por arma.
- **Perfil**: rank, pico da carreira, maestria de agente, accolades e as últimas partidas.
- **Partidas**: placar, rounds e o desempenho de cada um. Quem joga no modo anônimo continua anônimo.
- **Amigos**: quem está online e jogando o quê, com conversa pelo chat da Riot.
- **Várias contas**: main e smurf no mesmo login, cada uma com as suas favoritas.

## Como entrar

1. Abra [valbot.vinivent.dev](https://valbot.vinivent.dev) e clique em **Entrar com a Riot**.
2. Faça login na página oficial da Riot. Sua senha nunca passa pelo VALBOT.

Com a extensão, entrar é um clique e o acesso dura semanas. Sem ela, você cola no site o endereço em que a Riot parou e o acesso dura 1 hora.

## Instalar a extensão

Funciona no Chrome, Edge e Brave do computador.

1. Baixe o `valbot-extensao.zip` na [última versão](https://github.com/vinivent/valbot/releases/latest) e descompacte.
2. Abra `chrome://extensions` (no Edge, `edge://extensions`; no Brave, `brave://extensions`).
3. Ligue o **Modo do desenvolvedor**.
4. Clique em **Carregar sem compactação** e escolha a pasta `valbot-extensao`.

A extensão só conversa com o VALBOT e só age depois que você clica em entrar por lá.

## Rodar o seu

Node 24 sem dependências em runtime, React + Vite no site e SQLite pra guardar tudo.

```sh
cp .env.example .env   # gere o VALBOT_TOKEN com: openssl rand -hex 32
docker compose up -d --build
```

Login, API, bot do chat e agente do PC estão na [documentação técnica](docs/TECNICO.md).

<br>

<sub>O VALBOT não é endossado pela Riot Games e não reflete a visão nem a opinião da Riot Games ou de qualquer pessoa oficialmente envolvida na produção ou no gerenciamento das propriedades da Riot Games. Riot Games e todas as propriedades associadas são marcas comerciais ou marcas registradas da Riot Games, Inc. O VALBOT usa a API não oficial do client: use por sua conta e risco.</sub>
