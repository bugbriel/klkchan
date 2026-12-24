import { expect, test, type APIRequestContext } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

async function account(request: APIRequestContext, name: string) {
  await request.post(`${origin}/auth/register`, { headers: { "X-KLK-CSRF": "1" }, data: { username: name, email: `${name}@example.com`, password: "QA-test-password-1" } });
  const auth = await request.post(`${origin}/auth/token`, { form: { username: name, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  return (await auth.json() as { access_token: string }).access_token;
}

test("two people chat from a profile and one can block the other", async ({ page, browser }) => {
  const stamp = Date.now() % 1000000;
  const ana = `ana_${stamp}`, beto = `beto_${stamp}`;
  const other = await browser.newContext({ baseURL: "http://localhost:3100", locale: "es-DO" });
  const second = await other.newPage();
  const anaToken = await account(page.request, ana);
  const betoToken = await account(second.request, beto);
  await page.addInitScript(token => localStorage.setItem("klk_token", token), anaToken);
  await second.addInitScript(token => localStorage.setItem("klk_token", token), betoToken);

  await page.goto(`/u/${beto}`);
  await page.locator("main").getByRole("link", { name: "Enviar mensaje" }).first().click();
  await expect(page).toHaveURL(new RegExp(`/chat\\?u=${beto}$`));
  const box = page.getByRole("textbox", { name: "Mensaje" });
  await box.fill("Klk, ¿cómo va todo?");
  await box.press("Enter");
  await expect(page.locator(".chat-mine")).toContainText("Klk, ¿cómo va todo?");
  await expect(box).toHaveValue("");

  await second.goto("/");
  await second.locator("header").getByRole("link", { name: "Mensajes, 1 sin leer" }).click();
  await second.locator("main").getByRole("link", { name: new RegExp(ana) }).click();
  await expect(second.locator(".chat-theirs")).toContainText("Klk, ¿cómo va todo?");
  await expect(second.locator("header").getByRole("link", { name: "Mensajes, 0 sin leer" })).toBeVisible();
  await second.getByRole("textbox", { name: "Mensaje" }).fill("Todo bien por acá");
  await second.getByRole("button", { name: "Enviar" }).click();
  await expect(page.locator(".chat-theirs")).toContainText("Todo bien por acá", { timeout: 15000 });

  second.once("dialog", dialog => void dialog.accept());
  await second.getByRole("button", { name: "Bloquear" }).click();
  await expect(second.getByText("Bloqueaste a esta persona.")).toBeVisible();
  await box.fill("¿Sigues ahí?");
  await box.press("Enter");
  await expect(page.locator("main").getByRole("alert")).toHaveText("No puedes enviar mensajes a esta persona");

  await page.setViewportSize({ width: 375, height: 740 });
  await expect(page.locator(".chat-list")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Volver a las conversaciones" }).click();
  await expect(page.locator(".chat-list")).toBeVisible();
  await other.close();
});
