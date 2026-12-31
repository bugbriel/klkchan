import { expect, test } from "@playwright/test";

// Lo básico en Firefox y en el motor de Safari: entrar, publicar, comentar y seguir dentro al recargar.
test("log in, post, comment and keep the session after reloading", async ({ page }, info) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));

  await page.goto("/login");
  await page.getByLabel("Usuario o correo").fill("viewer_qa");
  await page.getByLabel("Contraseña", { exact: true }).fill("QA-test-password-1");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  const menu = page.locator("header").getByRole("button", { name: "Menú de perfil de viewer_qa" });
  await expect(menu).toBeVisible();

  await page.goto("/submit?c=noticias");
  const title = `Prueba en ${info.project.name}`;
  await page.getByLabel("Título").fill(title);
  await page.getByRole("textbox", { name: "Texto" }).fill("Publicado desde otro navegador");
  await page.getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(page).toHaveURL(/\/post\/\d+/);
  await expect(page.locator("main")).toContainText(title);

  await page.locator('form[id^="comment-form-"]').getByRole("textbox").fill("Y comentado también");
  await page.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(page.locator('li[id^="comment-"]')).toContainText("Y comentado también");

  await page.reload();
  await expect(menu).toBeVisible();
  await expect(page.locator('li[id^="comment-"]')).toHaveCount(1);
  expect(failures).toEqual([]);
});
