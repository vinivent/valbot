import { createInterface } from "node:readline/promises";
import { createApp } from "./app.ts";
import { analyzePregame } from "./match.ts";

const usage = `Uso:
  npm run cli -- login   cola o cookie da Riot (ssid=... ou o header Cookie inteiro), testa e salva
  npm run cli -- store   mostra a loja do dia
  npm run cli -- match   analisa a seleção de agentes atual`;

const app = createApp();
const command = process.argv[2];

try {
  if (command === "login") {
    const rl = createInterface({ input: process.stdin, output: process.stderr });
    const input = await rl.question("Cole o cookie da Riot e aperte Enter: ");
    rl.close();
    app.auth.setCookies(input);
    console.log(`OK, conectado como ${await app.auth.accountName()}`);
  } else if (command === "store") {
    console.log((await app.store()).text);
  } else if (command === "match") {
    console.log((await analyzePregame({ api: await app.vpsApi(), db: app.db, content: app.content })).text);
  } else {
    console.log(usage);
  }
} catch (error) {
  console.error(`Erro: ${(error as Error).message}`);
  process.exitCode = 1;
}
