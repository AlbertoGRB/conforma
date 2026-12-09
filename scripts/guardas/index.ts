import { resolve } from "node:path";
import type { Violacao } from "./arquivos.ts";
import { guardaChaveOpenai } from "./chave-openai.ts";
import { guardaDefinirRota } from "./definir-rota.ts";
import { guardaServiceRole } from "./service-role.ts";
import { guardaUrlMotor } from "./url-motor.ts";

const raiz = resolve(import.meta.dirname, "../..");

const guardas: { nome: string; rodar: (raiz: string) => Violacao[] }[] = [
  { nome: "service_role", rodar: guardaServiceRole },
  { nome: "chave da openai", rodar: guardaChaveOpenai },
  { nome: "definirRota", rodar: guardaDefinirRota },
  { nome: "url do motor", rodar: guardaUrlMotor },
];

let falhas = 0;
for (const { nome, rodar } of guardas) {
  const violacoes = rodar(raiz);
  if (violacoes.length === 0) {
    console.log(`ok     ${nome}`);
    continue;
  }
  falhas += violacoes.length;
  console.error(`FALHOU ${nome}`);
  for (const v of violacoes) console.error(`  ${v.arquivo}: ${v.motivo}`);
}

process.exit(falhas === 0 ? 0 : 1);
