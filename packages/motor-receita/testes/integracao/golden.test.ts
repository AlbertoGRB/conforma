import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { NomeMotor } from "@conforma/dominio/motor";
import { chamarDireto, caminhoGolden, lerGolden, montarGolden } from "../ferramentas/golden.ts";
import { casos, motor, urls, versaoFixada } from "./apoio.ts";

describe("golden da versão que está no ar", () => {
  for (const nome of ["regime-regular", "simples-nacional"] as NomeMotor[]) {
    it(`${nome}: cada caso do corpus responde igual ao golden gravado`, async () => {
      const v = await motor.versao(nome);
      if (!v.ok) throw new Error(JSON.stringify(v.erro));
      const versao = v.dados.versaoApp;
      const diferentes: string[] = [];
      let conferidos = 0;
      for (const caso of casos.filter((c) => c.motor === nome)) {
        const arquivo = caminhoGolden(nome, versao, caso.id);
        // Versão nova sem golden: a vigia gera o golden antes de o PR abrir. Aqui é falha.
        expect(existsSync(arquivo), `sem golden da ${versao} para ${caso.id}`).toBe(true);
        const atual = montarGolden(caso, versao, await chamarDireto(urls, caso));
        const gravado = lerGolden(arquivo);
        conferidos++;
        if (
          JSON.stringify(atual.resposta) !== JSON.stringify(gravado.resposta) ||
          atual.status !== gravado.status
        ) {
          diferentes.push(caso.id);
        }
      }
      expect(diferentes).toEqual([]);
      expect(conferidos).toBeGreaterThan(0);
    });
  }

  it("a versão no ar é a fixada no versao.env, na mesma base do banco", async () => {
    const fixada = versaoFixada();
    const regime = await motor.versao("regime-regular");
    const simples = await motor.versao("simples-nacional");
    expect(regime.ok && regime.dados.versaoApp).toBe(fixada["regime-regular"]);
    expect(simples.ok && simples.dados.versaoApp).toBe(fixada["simples-nacional"]);
    // As duas imagens saem da mesma base de dados.
    expect(regime.ok && simples.ok && regime.dados.versaoDb).toBe(
      simples.ok ? simples.dados.versaoDb : undefined,
    );
  });
});
