import { expect, test } from "@playwright/test";

test.describe("Jurisprudencia page", () => {
  test("renders simplified search and evidence panel", async ({ page }) => {
    await page.goto("/jurisprudencia");
    await expect(page.getByRole("heading", { name: "Pesquisa de Jurisprudencia com a JULIA" })).toBeVisible();
    await expect(
      page.getByPlaceholder(
        "Descreva o processo (fatos, tese, pedidos, fase processual). A JULIA transforma isso em consulta de jurisprudencia.",
      ),
    ).toBeVisible();
    await expect(
      page.getByPlaceholder("Palavras-chave (opcional) - ex: responsabilidade civil dano moral"),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Pesquisar jurisprudencia" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Sincronizar bases agora" })).toBeVisible();
  });

  test("shows blocked message when no indexed evidence", async ({ page }) => {
    await page.goto("/jurisprudencia");
    await page.getByPlaceholder("Palavras-chave (opcional) - ex: responsabilidade civil dano moral").fill("consulta sem indice");
    await page.getByRole("button", { name: "Pesquisar jurisprudencia" }).click();
    await expect(page.getByText(/Sem evidencias indexadas|Sem resultados|Bloqueado/i)).toBeVisible();
  });
});
