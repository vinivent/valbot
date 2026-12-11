# Product

<!-- impeccable:product-schema 1 -->

> Escrito sem a entrevista do `init`: o usuário estava dormindo quando pediu a plataforma. Tudo marcado *(inferido)*
> veio do pedido e do repositório, não de uma resposta dele. Confirmar na próxima conversa.

## Platform

web

## Stack

Backend: Node 24 rodando TypeScript direto, `node:sqlite`, zero dependência em runtime (decisão anterior do usuário).
Site: React + Vite + TypeScript + Tailwind + motion em `web/`, servido pelo próprio servidor Node.
*(delegado: o usuário pediu "componentes modernos" e animações suaves sem nomear stack; escolhi React/Vite pela
quantidade de estado da interface e porque o build sai em arquivos estáticos que o servidor sem dependências serve.)*

## Users

Um jogador só: o dono da conta (Valorant, servidor BR, elo Ascendente). Usa no PC e no celular, à noite, perto da hora
em que a loja vira (21h de Brasília) e antes de entrar na fila. O chat do OpenBot é a porta principal; o site é onde
ele vê tudo de forma visual. *(inferido do histórico do projeto)*

## Product Purpose

Companheiro pessoal de Valorant: loja diária com aviso de favoritas, coleção, e análise dos aliados na seleção de
agentes pra decidir se a fila é segura, com o time inimigo entrando quando a partida carrega. O site existe pra "ver qual a skin e ter acesso aos dados de forma visual".

## Positioning

Diferente de VALPAW e parecidos: é privado (só a conta do dono), conversa pelo chat do OpenBot, a senha nunca passa
pelo bot, e a análise da partida chega sozinha pelo agente do PC.

## Operating Context

- Loja vira às 21h BRT; rotina do OpenBot manda a loja às 21:05.
- Login da Riot por extensão do navegador; o cookie expira em semanas e o usuário reconecta pelo `/login`.
- Seleção de agentes dura ~80 s: a análise precisa ser lida em segundos.

## Capabilities and Constraints

- API do client do Valorant (não oficial). Jogador em modo anônimo nunca é consultado.
- A Riot não expõe mais o preço de todas as skins (`/store/v1/offers` responde 404): preço só quando a skin está na loja.
- Skins com nome em inglês (pedido do usuário); o resto da interface em português.
- Acesso ao site: token do VALBOT ou link de uso único pedido no chat (`/painel`).

## Brand Commitments

- Visual inspirado no Valorant e no VALPAW, "mais premium", com animações suaves e gradientes mesh no estilo
  feralui.dev/gradients nas cores do projeto (vermelho #FF4655, noite #0F1923, osso #ECE8E1). *(pedido explícito)*
- Não usar logo, fontes nem arte de agente da Riot. Imagens de skin, elo, mapa e cartão vêm da valorant-api como dado.

## Evidence on Hand

Dados reais da conta pela API (loja, carteira, coleção de 132 skins, elo). Nenhuma partida analisada ainda: a página
de partidas não pode mostrar exemplo como se fosse real.

## Product Principles

1. A skin é a estrela: imagem grande, raridade na cor, preço legível de longe.
2. Em segundos: o que importa (loja, risco na fila) aparece sem rolar nem clicar.
3. Nunca inventar dado: sem preço chutado, sem partida de exemplo apresentada como real.
4. Privado por padrão: nada da conta sai pro mundo, o site não é indexado.
