import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

async function login(page: Page, username: string) {
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  return { token: access_token, headers: { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" } };
}

test("verified and admin badges, the author card, and nothing on anonymous posts", async ({ page }) => {
  const admin = await login(page, "admin_qa");
  const create = async (slug: string, data: object) =>
    (await (await page.request.post(`${origin}/communities/${slug}/posts`, { headers: admin.headers, data })).json()) as { id: number };
  const post = await create("noticias", { title: "Publicación con insignia" });
  const secret = await create("confesiones", { title: "Confesión sin nombre", is_anonymous: true });

  await page.addInitScript(token => localStorage.setItem("klk_token", token), admin.token);
  await page.goto("/admin/users");
  const row = page.locator(".user-row").filter({ hasText: "@viewer_qa" });
  await row.getByRole("button", { name: "Verificar" }).click();
  await expect(row.getByText("Cuenta verificada")).toHaveCount(1);
  await expect(row.getByRole("button", { name: "Quitar verificación" })).toBeVisible();

  await page.goto(`/post/${post.id}`);
  const aside = page.locator(".desktop-trends").getByRole("region", { name: "Perfil de @admin_qa" });
  await expect(aside.getByRole("link", { name: "@admin_qa" })).toBeVisible();
  await expect(aside.getByTitle("Administrador de KLKChan")).toBeVisible();
  await expect(page.locator("main .post-card").getByTitle("Administrador de KLKChan")).toBeVisible();

  await page.goto(`/post/${secret.id}`);
  await expect(page.locator("main .post-card")).toContainText("Confesión sin nombre");
  await expect(page.locator(".profile-card")).toHaveCount(0);
  await expect(page.locator("main .badge-role, main .verified-mark")).toHaveCount(0);

  await page.goto("/u/viewer_qa");
  const profile = page.getByRole("region", { name: "Perfil de @viewer_qa" });
  await expect(profile.getByRole("heading", { name: "@viewer_qa" })).toBeVisible();
  await expect(profile.getByText("Cuenta verificada")).toHaveCount(1);
  await expect(profile.getByText(/Se unió en/)).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/post/${post.id}`);
  await expect(page.locator(".author-card-inline .profile-card")).toBeVisible();
});

test("the profile photo picker speaks the page language, not the browser's", async ({ page }) => {
  const api = "http://127.0.0.1:8100/api/v1";
  const name = `foto_${Date.now() % 1000000}`;
  await page.request.post(`${api}/auth/register`, { headers: { "X-KLK-CSRF": "1" }, data: { username: name, email: `${name}@example.com`, password: "QA-test-password-1" } });
  const auth = await page.request.post(`${api}/auth/token`, { form: { username: name, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
  await page.goto(`/u/${name}?editar=1`);
  const form = page.getByRole("form", { name: "Editar perfil" });
  await expect(form.getByText("Elegir foto")).toBeVisible();
  // El control nativo («Choose File», en el idioma del navegador) no se ve.
  await expect(form.locator('input[type="file"]')).toHaveClass("sr-only");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpemQAAAABJRU5ErkJggg==", "base64");
  await form.locator('input[type="file"]').setInputFiles({ name: "yo.png", mimeType: "image/png", buffer: png });
  await expect(form.getByRole("img", { name: "Tu foto" })).toBeVisible();
  await expect(form.getByText("Cambiar foto")).toBeVisible();
});
