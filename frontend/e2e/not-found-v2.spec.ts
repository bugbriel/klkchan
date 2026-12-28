import { expect, test } from "@playwright/test";

for (const lang of ["es", "en"] as const) {
  test(`404 offers both navigation choices in ${lang}`, async ({ page }) => {
    await page.addInitScript(language => localStorage.setItem("klk_lang", language), lang);
    const response = await page.goto("/pagina-qa-inexistente");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: lang === "es" ? "Esa página no existe" : "That page doesn't exist" })).toBeVisible();
    await expect(page.getByRole("link", { name: lang === "es" ? "Volver al inicio" : "Back to home" })).toHaveAttribute("href", "/");
    await expect(page.getByRole("link", { name: lang === "es" ? "Explorar comunidades" : "Explore communities" })).toHaveAttribute("href", "/communities");
    expect((await page.reload())?.status()).toBe(404);
    await page.getByRole("link", { name: lang === "es" ? "Volver al inicio" : "Back to home" }).click();
    await expect(page).toHaveURL("http://localhost:3100/");
    await page.goto("/pagina-qa-inexistente");
    await page.getByRole("link", { name: lang === "es" ? "Explorar comunidades" : "Explore communities" }).click();
    await expect(page).toHaveURL(/\/communities$/);
  });
}
