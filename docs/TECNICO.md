# VALBOT: documentação técnica

Bot pessoal de Valorant que fala pelo chat do OpenBot:

- **Loja diária**: as 4 skins do dia, o Mercado Noturno e, no site, a loja de acessórios (card, spray, chaveiro,
  título) com o preço em Kingdom Credits e a contagem até virar.
- **Skins favoritas**: `/fav <skin>` e aviso quando uma favorita aparece na loja.
- **Análise da partida**: na seleção de agentes, elo e histórico recente de cada aliado, com alerta de risco
  (troll ou feeder recente, saiu no meio, subiu de elo agora, sequência, possível smurf). Quando a partida carrega,
  o time inimigo entra na mesma análise. Cada jogador mostra as últimas 5 competitivas (V/D/E, com RR e K/D/A), o
  pico da vida, o agente (quando a partida carrega) e um botão que abre o perfil no tracker.gg. A página `/partida`
  (o `/partidas` antigo continua abrindo) mostra o mapa e uma tabela por time, com a média do rank dos visíveis. Clicando no nome abre um modal com o rank atual, o pico, o
  ato e as últimas 5 competitivas (mapa, agente, placar, K/D/A, ACS e RR), consultados na hora. Fica guardada só a
  partida atual: quando a próxima é analisada, a anterior sai do banco.
- **Plataforma web** em `https://valbot.vinivent.dev`: loja com as imagens e a contagem, pacote em destaque, Mercado
  Noturno, página de cada skin (variantes e vídeos dos níveis e das variantes), favoritas com o catálogo de Premium pra cima que ainda pode cair na loja (sem edições limitadas, Champions, VCT nem passe)
  (busca, raridade, cor e paleta), coleção por arma e a
  partida atual analisada. Pra entrar: `/painel` no chat (link de uso único) ou o `VALBOT_TOKEN`.
- **Perfil** (`/perfil`, clicando no seu nome): rank atual com RR, pico da carreira com o ato, resumo da carreira,
  accolades, maestria de agente, top 6 armas e as últimas 8 partidas. As armas somam as partidas com rounds: abates
  pela arma que deu o abate, HS% e mortes pela arma comprada no round (aproximação, a Riot não separa tiro por arma).
  A Riot só guarda umas 100 partidas (umas 4 semanas), então não existe "vida toda" na API: o VPS guarda as armas de
  cada partida no `kv` (`arsenal:v1:<puuid>`) pra sempre, puxa todo o histórico que a Riot ainda tem na primeira visita
  (em segundo plano, de 30 em 30 min no máximo, e o site atualiza sozinho enquanto soma) e, pra sua conta ativa, a cada
  6 h mesmo sem abrir o perfil. O total só cresce. Os abates mostrados são uma estimativa da vida toda: o `mmr` dá o
  número de partidas de cada fila desde sempre (competitivo, sem classificação, premier e frenético, que vale 0,4 por
  ser curto; as outras filas vêm com número repetido e ficam de fora), e os abates de cada arma nas partidas guardadas
  são multiplicados por (partidas da vida toda / partidas guardadas), com no mínimo 10 guardadas. HS e K/D vêm só das
  guardadas. O site marca com ≈ e explica num ícone de info. `/jogador/:puuid` mostra o mesmo de outra pessoa.
- **Partida** (clicando numa partida do perfil, `/perfil/partida/:id` ou `/jogador/:puuid/partida/:id`): placar
  final, os dois times com agente, elo na época, K/D/A, ACS, ADR e HS, e os rounds (quem ganhou e como). Mata-mata
  vira classificação. Nome só aparece de quem é você, do grupo do jogador ou seu amigo; o resto aparece pelo agente,
  como no jogo, e o VALBOT nem consulta o nome de quem não conhece.
- **Amigos** (`/amigos`): quem está online e fazendo o quê (fila, seleção, partida com placar), rank, RR e pico de
  cada um, perfil completo e conversa pelo chat da Riot.
- **Grupo** (botão no topo): quem está no seu grupo, o modo, se está na fila, e iniciar ou sair da fila. Só funciona
  com o VALORANT aberto no PC.

Os nomes das skins ficam em inglês; a busca aceita o nome em português também.

## Como funciona

```
 Riot                                VPS                                   OpenBot (na VPS)
 chat da Riot (XMPP)                 VALBOT (Docker, 127.0.0.1:8787)       agente "Valorant"
   seu status muda pra PREGAME ────→   analisa os aliados e salva     ←──── skill: GET /store, /favs, /match
   seu status muda pra INGAME  ────→   analisa o time inimigo e junta
                                       site /partida mostra ao vivo         rotina agendada "Loja diária" → GET /store
 PC (opcional)
 valbot-agent.exe ──POST /pregame──→   mesma análise, com os tokens do client
```

- **VPS** guarda o cookie da Riot (nunca a senha), renova o token sozinha e atende a loja e as favoritas com o PC desligado.
- **Partidas sem depender de nada:** a VPS fica conectada no chat da Riot com cada conta do dono (presença `offline`,
  ninguém te vê online por isso). O chat manda o seu próprio status em tempo real; quando ele vira seleção de
  agentes, a VPS pede o id da partida e analisa na hora. Quando vira partida (a tela de carregamento), ela lê a partida
  inteira no core-game e analisa o time inimigo, que só existe a partir daí; se a seleção não foi analisada (a VPS
  reiniciou no meio, por exemplo), analisa os dois times. Range e mata-mata, que não têm dois times, ficam de fora.
  Não é polling: é o mesmo aviso que os seus amigos recebem.
  A conexão cai e volta sozinha (5 s, dobrando até 10 min).
- **Agente do PC** é opcional: lê a API local do client e manda os tokens dele (valem 1h). Serve quando o cookie da
  VPS expirou. A análise é a mesma e não repete: cada partida é analisada uma vez só.
- **OpenBot** é a interface: a skill ensina o agente a chamar a API e uma rotina agendada manda a loja. É a única
  mensagem que chega sem você pedir; a análise fica no site e o `/match` responde na hora porque ela já está pronta.
  A rotina webhook "Partida encontrada" não recebe mais nada e pode ser apagada.

Stack: Node 24 rodando TypeScript direto, `node:sqlite` pro cache, as favoritas e as partidas. Zero dependência em
runtime. O site (`web/`) é React + Vite + Tailwind + motion; o Docker gera o build e o servidor Node serve os arquivos.

## Subir na VPS

```sh
git clone git@github.com:vinivent/valbot.git ~/valbot && cd ~/valbot
cp .env.example .env
sed -i "s/^VALBOT_TOKEN=.*/VALBOT_TOKEN=$(openssl rand -hex 32)/" .env
docker compose up -d --build
curl -s 127.0.0.1:8787/health
```

DNS: registro `A` de `valbot.vinivent.dev` pra IP da VPS. Caddy (`/etc/caddy/Caddyfile`):

```
valbot.vinivent.dev {
	encode zstd gzip
	reverse_proxy 127.0.0.1:8787
}
```

Atualizar: `git pull && docker compose up -d --build`.

## Login da Riot

A senha não vai pra VPS. A pessoa entra na página da própria Riot e o VALBOT só recebe a sessão. A Riot recusa
janelas controladas por programa (responde "usuário ou senha incorretos"), por isso o login acontece no navegador
de verdade.

Qualquer conta da Riot pode entrar no site. Cada pessoa vira um usuário com uma ou mais contas (main e smurf), troca
de conta pelo menu do cabeçalho e tem as favoritas separadas por conta. As credenciais da Riot ficam na tabela
`accounts`, cifradas (AES-256-GCM) com uma chave derivada do `VALBOT_TOKEN`: trocar o token desconecta todas.

**Com a extensão (Chrome, Edge ou Brave do computador):** o botão "Entrar com a Riot" abre o login da Riot com um
`state` assinado que vale 15 minutos (`vb1.…`) e grava esse `state` no cookie `vb_login` do site. A Riot volta pra
`playvalorant.com/opt_in#…&state=vb1.…` (que redireciona pra `/pt-br/opt_in/`); a extensão cobre essa página com um overlay
("Entrando no VALBOT", depois "Tudo pronto" com o botão "Acessar o VALBOT"), confere que o `state` é o mesmo do cookie `vb_login` daquele
navegador (senão mostra o erro e não manda nada), manda os cookies de `auth.riotgames.com` pra `POST /api/login/riot` e o botão leva a aba
pra `/entrar/riot?ticket=…` (o ticket vale 10 minutos e uma vez só). O ticket só vale no navegador que tem o cookie daquele `state`, então um link de login
mandado por outra pessoa não entra na conta de ninguém. A sessão renova sozinha e dura semanas: a cada renovação a
Riot gira os cookies e o VALBOT guarda os novos.

**O que cada login enxerga:** a sessão do site lembra quais contas foram provadas naquele navegador. Entrar com uma
conta abre só ela, mesmo que o usuário tenha outras; as outras aparecem quando a pessoa adiciona cada uma ali. Só a
sessão do dono (`VALBOT_TOKEN` ou `/painel`) vê todas as contas dele e as partidas. Quem prova uma conta que estava
em outro usuário leva a conta, mas com as próprias credenciais: os cookies de outra pessoa nunca mudam de dono, e
conta do dono não sai do dono. Tentativas de login são limitadas por IP.

"Adicionar outra conta" manda `prompt=login`, então a Riot pede login mesmo se o navegador já estiver logado.

**Instalar a extensão:** o login do site baixa o `valbot-extensao.zip` direto da [última
release](https://github.com/vinivent/valbot/releases/latest), que traz o passo a passo. Descompacte, abra
`chrome://extensions` (no Edge, `edge://extensions`), ligue o **Modo do desenvolvedor**, clique em **Carregar sem
compactação** e escolha a pasta `valbot-extensao`. A extensão não guarda segredo: ela só conversa com
`valbot.vinivent.dev`.

**Publicar uma versão nova da extensão:** suba o `version` do `extension/manifest.json`, rode `npm run extension`
(gera `dist/valbot-extensao.zip`) e crie a release com o zip:
`gh release create vX.Y.Z dist/valbot-extensao.zip --title "Extensão X.Y.Z" --latest`. O link do login sempre aponta
pra última release. Se a versão antiga parar de funcionar, suba o `MIN_EXTENSION` em `web/src/pages/Login.tsx`.

**Sem extensão (celular, outros navegadores):** a pessoa abre o login da Riot numa aba nova, copia o endereço da
página em que a Riot parou (`https://playvalorant.com/opt_in#access_token=…`) e cola no site
(`POST /api/login/token`). Esse jeito vale 1 hora, que é quanto dura o token; depois é só entrar de novo.

**Conta do bot:** é a primeira conta do usuário dono (quem entra com o `VALBOT_TOKEN` ou pelo `/painel`). O `/login`
do chat manda o link `/entrar?renovar`: o dono clica em entrar, faz o login da Riot, e quando uma conta do dono
renova o bot fica sabendo pelo `/login/status`. Plano B: copie o
header `Cookie` da requisição `authorize` na aba Rede do DevTools e rode
`docker compose exec valbot node src/cli.ts login` na VPS. O cookie antigo em `kv.riot_cookies` vira a conta do
dono sozinho no primeiro boot, e as favoritas antigas vão com ele.

## OpenBot

O setup é feito pelo próprio chat, sem copiar segredo:

1. Em qualquer agente que você já tem (ex.: Tintin), peça pra criar o agente "Valorant" (`openbot.create_agent`).
2. No chat do Valorant, cole a mensagem de setup (abaixo). O agente:
   - pede o `VALBOT_TOKEN` num formulário seguro (`openbot.request_api_key`), sem o token aparecer no chat;
   - baixa a skill em `GET /skill` e cria a skill `valorant`;
   - cria a rotina agendada **Loja diária** (21:05, a loja vira às 21h de Brasília);
   - cria a rotina webhook **Partida encontrada** (evento `valorant.pregame`);
   - depois que você aperta **Give the signing secret to Valorant** no card do webhook, registra URL e segredo no
     VALBOT (`PUT /openbot/webhook`), que manda uma mensagem de teste pela rotina.

Reserva: `OPENBOT_WEBHOOK_URL` e `OPENBOT_WEBHOOK_SECRET` no `.env` da VPS valem quando nada foi registrado pela API.

## Agente do PC (Windows, opcional)

Não é mais preciso pra análise aparecer: a VPS percebe a seleção de agentes pelo chat da Riot. O agente continua útil
se o cookie da VPS expirar, porque ele usa os tokens do client aberto.

```sh
npm run agent:build   # gera dist/valbot-agent.exe (precisa do Bun)
```

Coloque o `valbot-agent.exe` numa pasta com um `valbot-agent.json` (modelo em `valbot-agent.example.json`):

```json
{ "url": "https://valbot.vinivent.dev", "token": "o VALBOT_TOKEN" }
```

Rode o exe. Pra abrir junto com o Windows, crie um atalho dele em `shell:startup`. A janela mostra o estado
(`MENUS`, `PREGAME`, `INGAME`) e a análise que foi enviada.

## Plataforma web

- Entrar: "Entrar com a Riot" em `/entrar` (veja Login da Riot). O dono também entra pelo `/painel` do chat (link
  de uso único, vale 10 min) ou colando o `VALBOT_TOKEN`. A sessão é um cookie assinado com o id do usuário e uma
  chave derivada do token, vale 30 dias; a conta ativa fica no cookie `vb_conta`. Trocar o token derruba todas.
- Análise de pré-jogo (`/partidas`), o chat do OpenBot e o agente do PC são só do dono. Amigos, grupo, perfil,
  loja, coleção e favoritas funcionam pra qualquer conta.
- Preço de skin só aparece quando ela está na sua loja: a Riot tirou do ar a rota que dava o preço de todas.
- Rotas do site (`/`, `/favoritas`, `/colecao`, `/partidas`, `/perfil`, `/amigos`, `/jogador/:puuid`, `/skin/:id`,
  `/entrar`) e `/api/*` aceitam o cookie; `/api/*` também aceita o Bearer. Pedidos que mudam algo pelo cookie precisam
  vir do próprio site (Origin).
- Amigos e mensagens usam o chat da Riot (XMPP) com a sessão da VPS. A conexão abre quando você abre a página e fecha
  depois de 3 minutos sem uso. Ela entra com presença `offline`, então você não aparece online por causa do site.
  Mensagem só vai pra quem está na sua lista de amigos, até 500 caracteres e 10 por minuto.
- O grupo vem da API do jogo (`glz`), que só responde com o VALORANT aberto. A tela consulta a cada 4 s enquanto está
  aberta. Iniciar, sair e trocar o modo só funcionam pro dono do grupo.

## API

Todas as rotas, menos `/health` e as do site, pedem `Authorization: Bearer $VALBOT_TOKEN`.

| Rota | O que faz |
| --- | --- |
| `GET /health` | `{ ok: true }` |
| `GET /store` | Loja do dia + Mercado Noturno. `text` vem pronto pro chat; `favoritesFound` lista favoritas na loja. |
| `GET /favs` | Lista as favoritas. |
| `POST /favs` `{query}` | Busca a skin (pt-BR ou inglês). Uma só: salva (`added`). Várias: devolve `candidates`. |
| `DELETE /favs` `{query}` | Tira uma favorita. |
| `GET /match` | A análise da partida atual: na seleção, os aliados; com a partida carregada, também o time inimigo (a VPS já fez sozinha; se ainda não fez, faz na hora). |
| `POST /pregame` `{puuid, accessToken, entitlementsToken}` | Usado pelo agente do PC (opcional). Analisa uma vez por partida e salva; não manda nada pro chat. |
| `POST /login/request` | Devolve o `link` (`/entrar?renovar`) e marca o login como pendente. |
| `GET /login/status` | `status` (`idle` ou `pending`), `account` depois do login, ou `error`. |
| `POST /cookie` `{cookie}` | Extensão antiga (com token). Salva o cookie na conta do dono, testa e devolve `account`. |
| `GET /skill` | O `openbot/SKILL.md`, pro agente do OpenBot criar a skill. |
| `PUT /openbot/webhook` `{url, secret}` | Registra a rotina webhook do OpenBot e manda um teste por ela. |
| `POST /panel/link` | Link de acesso único pro site (10 min), usado pelo `/painel` do chat. |
| `GET /api/overview`, `/api/store`, `/api/skins`, `/api/skins/:id`, `/api/favs`, `/api/collection`, `/api/matches` | Dados do site. `/api/matches` traz a `match` atual (ou `null`) e o `live` (conta, estado, partida, analisando). |
| `GET /api/matches/players/:puuid` | Só do dono, e só pra jogador visível da partida atual (404 pro resto, oculto nunca tem puuid salvo): rank, pico, ato e as últimas 5 competitivas com mapa, agente, placar e RR. |
| `GET /api/live` | Só o `live`: o site consulta a cada 8 s pra acender o aviso no menu Partidas. |
| `POST /api/favs` `{uuid}`, `DELETE /api/favs/:uuid` | Favoritar e desfavoritar pelo site, na conta ativa. |
| `POST /api/login/start` `{add}` | Abre um login: devolve a `url` da Riot e grava o cookie `vb_login`. Sem sessão. |
| `POST /api/login/riot` `{state, cookie}` | Usado pela extensão. Testa a sessão na Riot e devolve `next` (`/entrar/riot?ticket=…`). Sem sessão. |
| `POST /api/login/token` `{url}` | Login colado: o endereço final da Riot. Vale 1 hora. Sem sessão, só do próprio site. |
| `GET /api/me` | Usuário, se é o dono, conta ativa e contas (`expiresAt` nas de 1 hora). |
| `PUT /api/accounts/active` `{puuid}`, `DELETE /api/accounts/:puuid` | Troca a conta ativa e tira uma conta. |
| `GET /api/profile`, `GET /api/players/:puuid` | Perfil: rank, pico, carreira, accolades, maestria e últimas partidas. |
| `GET /api/match/:id?player=<puuid>` | Placar de uma partida do ponto de vista do jogador (padrão: você): times, rounds e nomes só de quem pode aparecer. |
| `GET /api/friends` | Amigos com presença, atividade, rank e pico (abre o chat da Riot). |
| `GET /api/friends/:puuid/messages`, `POST` `{text}` | Conversa com um amigo e envio de mensagem. |
| `GET /api/party` | Grupo atual (`open: false` com o jogo fechado). |
| `POST /api/party/queue/start`, `POST /api/party/queue/stop`, `PUT /api/party/queue` `{queueId}` | Fila do grupo (só o dono). |
| | `/api/skins` só traz skins Premium, Exclusive e Ultra com animação, cada uma com a paleta lida da imagem (`src/palette.ts`, guardada na tabela `palettes`). `pending` conta as que ainda estão sendo lidas logo depois do deploy. |

## Desenvolvimento

```sh
npm install        # só o typecheck (typescript, @types/node)
npm test
npm run typecheck
VALBOT_TOKEN=dev npm start

cd web && npm install && cd ..
npm run web:dev    # site em localhost:5173, com /api indo pra VPS com o token do valbot-agent.json
npm run web:build  # gera web/dist, que o servidor serve
```

Os limites da análise ficam em `LIMITS`, em [`src/match.ts`](../src/match.ts). São um chute inicial: calibrar com partidas reais.

Organização do servidor: [`src/main.ts`](../src/main.ts) só monta as peças. `src/http/` tem o roteador, sessões, acesso e
arquivos do site; `src/routes/` tem as rotas por área (público, site, social, bot); os serviços (`dashboard`,
`profile`, `friends`, `party`, `pregame`) recebem as dependências por parâmetro. `src/riot/` fala com a Riot: `api.ts`
(HTTP), `xmpp.ts` + `chat.ts` (chat) e `presence.ts` (presença, usada também pelo agente do PC).

## Riscos

A API do client não é oficial e vai contra os termos da Riot, que tolera esse uso há anos, sem garantia. Por isso:
jogador em modo anônimo nunca é consultado, a VPS não faz polling (a detecção é pelo status que o chat da Riot empurra), partidas antigas
ficam em cache pra sempre e o histórico recente por 5 minutos. A detecção da
seleção de agentes usa o chat da Riot, que empurra o status; a VPS só chama a API do jogo quando a seleção começa e
quando a partida carrega. Cada jogador custa até 7 requisições (as atualizações de elo, o MMR pro pico e as 5 últimas
partidas); as partidas ficam no mesmo cache do perfil, pra sempre, então jogador repetido sai quase de graça. O perfil
guarda cada partida resumida pra sempre e o MMR por 3 minutos; o primeiro perfil de alguém custa umas 13 requisições,
os seguintes quase nada.
