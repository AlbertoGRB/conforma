import { expect, test } from "./apoio/teste.ts";

test.use({ seed: "leitura" });

// O web do e2e sobe sem chave da OpenAI: o assistente responde pelo manual.
test("ajuda: convite do tour, manual da tela aberta e assistente pelo manual", async ({ page }) => {
  await page.goto("/pendencias");
  await expect(page.getByRole("heading", { name: "Pendências", level: 1 })).toBeVisible();

  // Primeiro acesso: o convite não cobre a tela e some de vez depois do tour.
  const convite = page.getByRole("region", { name: "Primeiro acesso" });
  await expect(convite).toBeVisible();
  await convite.getByRole("button", { name: "Começar o tour" }).click();
  const tour = page.getByRole("dialog", { name: "Tour do Conforma" });
  await expect(tour.getByText(/^Passo 1 de \d$/)).toBeVisible();
  await tour.getByRole("button", { name: "Próximo" }).click();
  await expect(tour.getByText(/^Passo 2 de \d$/)).toBeVisible();
  await tour.getByRole("button", { name: "Pular o tour" }).click();
  await expect(tour).toBeHidden();
  await expect(convite).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Pendências", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Primeiro acesso" })).toHaveCount(0);

  // O botão Ajuda abre o manual da tela em que a pessoa está.
  await page.getByRole("button", { name: "Ajuda" }).click();
  const ajuda = page.getByRole("dialog", { name: "Ajuda: Pendências" });
  await expect(ajuda.getByRole("heading", { name: "Como usar" })).toBeVisible();

  // Sem a IA, a resposta é a pergunta pronta mais parecida, e a tela diz de onde veio.
  await ajuda.getByRole("tab", { name: "Perguntar" }).click();
  await ajuda
    .getByRole("textbox", { name: "Sua pergunta sobre esta tela" })
    .fill("O que é cClassTrib?");
  await ajuda.getByRole("button", { name: "Perguntar" }).click();
  await expect(ajuda.getByText(/^Resposta para: /)).toBeVisible();
  await expect(ajuda.getByText(/Resposta do manual\./)).toBeVisible();

  // No glossário, os termos que aparecem nas telas.
  await ajuda.getByRole("tab", { name: "Glossário" }).click();
  await expect(ajuda.getByText("Simples Nacional híbrido", { exact: true })).toBeVisible();
});
