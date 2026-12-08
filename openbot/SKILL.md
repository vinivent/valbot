---
name: valorant
description: Loja diária do Valorant, skins favoritas e análise dos aliados na seleção de agentes, pela API do valbot na VPS.
---

# Valorant (valbot)

O valbot roda na VPS e fala com a API do client do Valorant. Você só chama a API dele e repassa as respostas.

- Base: `https://valbot.vinivent.dev`
- Autenticação: header `Authorization: Bearer <token>`. O token é a API key `VALBOT_TOKEN` deste agente
  (`openbot.list_api_keys` mostra o arquivo). Nunca mostre o token no chat.

```sh
TOKEN="$(cat <arquivo da key VALBOT_TOKEN>)"
curl -s https://valbot.vinivent.dev/store -H "Authorization: Bearer $TOKEN"
```

## Comandos

| O usuário pede | Chamada | O que responder |
| --- | --- | --- |
| loja, "o que tem na loja" | `GET /store` | O campo `text`, como veio. Se `favoritesFound` não estiver vazio, mande antes uma mensagem curta destacando a favorita. |
| `/fav <skin>` | `POST /favs` com `{"query":"<skin>"}` | `added` é o nome salvo. Se `added` for `null`, mostre `candidates` (de `total`) e pergunte qual. |
| `/unfav <skin>` | `DELETE /favs` com `{"query":"<skin>"}` | `removed` é o nome tirado. Se for `null`, mostre `candidates`. |
| `/favs` | `GET /favs` | A lista `favs`, um nome por linha. |
| "analisa minha partida", "quem tá comigo" | `GET /match` | O campo `text`, como veio. |
| `/login`, "reconecta minha conta", "o login expirou" | `POST /login/request` | Veja abaixo. |

A busca de skin aceita nome em português ou inglês, sem acento.

## Login (/login)

Quando o usuário pede `/login` (ou quando algo falhou com `503` por cookie expirado):

1. Chame `POST /login/request`. Se `agentOnline` for `false`, diga que o programa valbot-agent não está rodando no PC e pare aqui.
2. Se `agentOnline` for `true`, diga: "Abri uma janela de login no seu PC. Faça o login na conta da Riot por lá (sua senha não passa por aqui)."
3. Acompanhe com `GET /login/status` a cada ~5s, algumas vezes:
   - `account` preenchido: diga "Pronto, conectado como <account>." e pare.
   - `error` preenchido: repasse o erro em uma linha.
   - ainda `pending`/`claimed`: siga esperando (até ~2 min).

A senha do usuário nunca passa pelo bot nem pela VPS: ele loga numa janela do próprio navegador, na tela real da Riot.

## Erros

A resposta de erro tem `{"error": "..."}`. Repasse em uma linha.

- `503`: o cookie da Riot expirou. Diga pra refazer o login na VPS: `docker compose exec valbot node src/cli.ts login`.
- `404` em `/match`: não está na seleção de agentes agora.
- `502`: a Riot respondeu com erro. Repasse a mensagem.

## Rotinas

- **Loja diária** (agendada): chame `GET /store` e mande o `text`, com o destaque de favorita se houver.
- **Partida encontrada** (webhook, evento `valorant.pregame`): o evento já traz a análise pronta em `data.text`.
  Mande exatamente esse texto, sem comentar e sem chamar a API. A seleção de agentes dura uns 80 segundos, então seja rápido.

## Como ler a análise

`[ok]` sem alerta, `[!]` atenção (subiu de elo agora, sequência de derrotas, possível smurf), `[!!]` risco
(partida recente de troll ou feeder, saiu no meio, penalidade de AFK), `[?]` sem dados ou modo anônimo.
Jogador em modo anônimo nunca é consultado. O bot só informa: a decisão de sair da fila é do usuário.
