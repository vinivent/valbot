---
name: valorant
description: Loja diária do Valorant, skins favoritas e análise da partida (aliados na seleção de agentes, time inimigo quando a partida carrega), pela API do valbot na VPS.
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
| "analisa minha partida", "quem tá comigo", "quem é o time inimigo" | `GET /match` | O campo `text`, como veio. O VALBOT já analisou sozinho quando a seleção começou, então a resposta é imediata. Com a partida carregada, o texto traz também o bloco "Time inimigo". |
| `/login`, "reconecta minha conta", "o login expirou" | `POST /login/request` | Veja abaixo. |
| `/painel`, "abre o site", "link da plataforma" | `POST /panel/link` | Mande o `link` e diga que vale uma vez, por 10 minutos. |

Os nomes das skins vêm em inglês (como no jogo em inglês). A busca aceita inglês ou português, sem acento.

## Plataforma (/painel)

O site `https://valbot.vinivent.dev` mostra a loja com as imagens, as favoritas, a coleção e a partida atual analisada.
`POST /panel/link` devolve um `link` de acesso único: quem abrir entra no site por 30 dias naquele navegador.
Mande o link só pro usuário, nunca em grupo.

## Login (/login)

Quando o usuário pede `/login`, ou quando algo falhou com `503` (cookie da Riot expirou):

1. Chame `POST /login/request`. A resposta traz `link`.
2. Mande o link e diga: "Abre no navegador onde a extensão do valbot está instalada, clica em Entrar com a Riot e faz o login. Se a Riot ainda lembrar de você, nem precisa digitar nada."
3. Acompanhe com `GET /login/status` a cada ~5s, por até ~3 min:
   - `account` preenchido e `status` igual a `idle`: diga "Pronto, conectado como <account>." e pare.
   - `error` preenchido: repasse o erro em uma linha.
   - `status` ainda `pending`: siga esperando.

A senha do usuário nunca passa pelo bot nem pela VPS: ele loga na página da própria Riot, e a extensão só manda o cookie da sessão.

## Erros

A resposta de erro tem `{"error": "..."}`. Repasse em uma linha.

- `503`: o cookie da Riot expirou. Siga o fluxo de `/login` acima.
- `404` em `/match`: não está na seleção de agentes nem numa partida com dois times agora.
- `502`: a Riot respondeu com erro. Repasse a mensagem.

## Rotinas

- **Loja diária** (agendada): chame `GET /store` e mande o `text`, com o destaque de favorita se houver.

Essa é a única mensagem que o bot manda sem ser chamado. A análise da partida aparece sozinha no site
(`/partidas`) e o bot só responde quando o usuário pergunta.

## Como ler a análise

`[ok]` sem alerta, `[!]` atenção (subiu de elo agora, sequência de derrotas, possível smurf), `[!!]` risco
(partida recente de troll ou feeder, saiu no meio, penalidade de AFK), `[?]` sem dados ou modo anônimo.
Jogador em modo anônimo nunca é consultado. O bot só informa: a decisão de sair da fila é do usuário.
