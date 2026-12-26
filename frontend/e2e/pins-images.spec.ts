import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function login(page: Page, username: string) {
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  return { token: access_token, headers: { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" } };
}

test("a moderator pins a post, a pasted image goes into a comment and posts earn medals", async ({ page }) => {
  const admin = await login(page, "admin_qa");
  // Una comunidad que las demás pruebas no usan: fijar cambia el orden.
  const create = async (title: string) =>
    (await (await page.request.post(`${origin}/communities/samana/posts`, { headers: admin.headers, data: { title } })).json()) as { id: number };
  const older = await create("La más vieja de Samaná");
  await create("La más nueva de Samaná");
  for (let i = 0; i < 10; i++) await page.request.post(`${origin}/posts/${older.id}/comments`, { headers: admin.headers, data: { body: `comentario ${i}` } });

  await page.addInitScript(token => localStorage.setItem("klk_token", token), admin.token);
  await page.goto("/c/samana");
  await page.getByRole("button", { name: "Recientes" }).click();
  const cards = page.locator("main .post-card");
  await expect(cards.first()).toContainText("La más nueva");
  const old = cards.filter({ hasText: "La más vieja" });
  await expect(old.getByRole("list", { name: "Medallas de la publicación" })).toContainText("Conversada");
  await old.getByRole("button", { name: "Opciones de la publicación" }).click();
  await page.getByRole("menuitem", { name: "Fijar" }).click();
  await expect(cards.first()).toContainText("La más vieja");
  await expect(cards.first()).toContainText("Fijada");

  await page.goto(`/post/${older.id}`);
  const editor = page.locator("main .editor-input").first();
  await editor.evaluate((node, base64) => {
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "pegada.png", { type: "image/png" }));
    node.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, PNG);
  await expect(page.getByRole("img", { name: "Imagen adjunta" })).toBeVisible();
  await expect(editor).toHaveText("");
  await page.locator("main").getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(page.getByRole("img", { name: "Imagen del comentario" })).toHaveCount(1);
  await expect(page.getByRole("img", { name: "Imagen adjunta" })).toHaveCount(0);
});
