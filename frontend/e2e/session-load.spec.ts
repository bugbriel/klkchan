import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

// Entra con sesión guardada y retiene la respuesta de "quién soy", como en una conexión lenta.
async function openWithSlowSession(page: Page, path: string) {
  const response = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await response.json() as { access_token: string };
  await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/users/me", async route => { await gate; await route.continue(); });
  const asked = page.waitForRequest("**/api/v1/users/me"); // la página ya responde
  await page.goto(path);
  await asked;
  return async () => {
    release();
    await expect(page.getByRole("button", { name: /Notificaciones/ })).toBeVisible(); // sesión cargada
  };
}

test("what was typed survives the session finishing loading", async ({ page }) => {
  const finishLoading = await openWithSlowSession(page, "/submit?c=noticias");
  await page.getByLabel("Título").fill("No me borres");
  const body = page.getByRole("textbox", { name: "Texto" });
  await body.fill("ni este texto");
  await finishLoading();
  await expect(page.getByLabel("Título")).toHaveValue("No me borres");
  await expect(body).toHaveText("ni este texto");
});

test("a filter chosen while the session loads stays chosen", async ({ page }) => {
  const finishLoading = await openWithSlowSession(page, "/notifications");
  const unread = page.locator("main").getByRole("button", { name: "No leídas" });
  await unread.click();
  await expect(unread).toHaveAttribute("aria-pressed", "true");
  await finishLoading();
  await expect(unread).toHaveAttribute("aria-pressed", "true");
});
