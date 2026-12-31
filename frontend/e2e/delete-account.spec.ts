import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:8100/api/v1";
const password = "QA-test-password-1";

test("deleting the account signs out, keeps the post without a name and cannot log in again", async ({ page }) => {
  const registered = await page.request.post(`${api}/auth/register`, { data: { username: "se_va_qa", email: "se_va_qa@example.com", password } });
  expect(registered.ok()).toBeTruthy();
  const auth = await page.request.post(`${api}/auth/token`, { form: { username: "se_va_qa", password }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  const created = await page.request.post(`${api}/communities/noticias/posts`, { headers: { Authorization: `Bearer ${access_token}` }, data: { title: "Me despido QA" } });
  const { id } = await created.json() as { id: number };

  await page.goto("/login");
  await page.getByLabel("Usuario o correo").fill("se_va_qa");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.locator("header").getByRole("button", { name: "Menú de perfil de se_va_qa" })).toBeVisible();

  await page.goto("/settings/account");
  await page.getByRole("button", { name: "Eliminar mi cuenta" }).click();
  const section = page.locator('section[aria-labelledby="delete-title"]');
  const confirm = section.getByRole("button", { name: "Eliminar para siempre" });
  await expect(confirm).toBeDisabled();
  await section.getByLabel(/Escribe tu nombre de usuario/).fill("se_va_qa");
  await section.getByLabel("Contraseña actual", { exact: true }).fill("no-es-esta");
  await confirm.click();
  await expect(section.getByRole("alert")).toContainText("Contraseña actual incorrecta");
  await section.getByLabel("Contraseña actual", { exact: true }).fill(password);
  await confirm.click();

  await expect(page).toHaveURL("http://localhost:3100/");
  await expect(page.locator("header").getByRole("link", { name: /Entrar/ })).toBeVisible();
  await page.goto(`/post/${id}`);
  await expect(page.locator("main")).toContainText("Me despido QA");
  await expect(page.locator("main .post-card")).toContainText("usuario eliminado");
  await expect(page.locator("main")).not.toContainText("se_va_qa");
});
