import { expect, test } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";
const csrf = { "X-KLK-CSRF": "1" };

test("admin can enable and disable read-only while public writes are restricted", async ({ page }) => {
  const login = async (username: string) => {
    const response = await page.request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: csrf });
    expect(response.ok()).toBeTruthy();
    return (await response.json() as { access_token: string }).access_token;
  };
  const admin = await login("admin_qa");
  const viewer = await login("viewer_qa");
  const adminHeaders = { ...csrf, Authorization: `Bearer ${admin}` };
  const userHeaders = { ...csrf, Authorization: `Bearer ${viewer}` };
  const settingsResponse = await page.request.get(`${origin}/admin/settings`, { headers: adminHeaders });
  expect(settingsResponse.ok()).toBeTruthy();
  const original = await settingsResponse.json() as Record<string, unknown>;
  expect(original.read_only).toBe(false);
  const postResponse = await page.request.post(`${origin}/communities/noticias/posts`, { headers: userHeaders, data: { title: "Restricciones QA" } });
  expect(postResponse.status()).toBe(201);
  const { id } = await postResponse.json() as { id: number };
  try {
    await page.addInitScript(token => localStorage.setItem("klk_token", token), admin);
    await page.goto("/admin/settings");
    const toggle = page.getByRole("checkbox", { name: "Modo solo lectura (emergencia)" });
    await toggle.check();
    page.once("dialog", dialog => void dialog.accept());
    await page.getByRole("button", { name: "Guardar ajustes" }).click();
    await expect(page.getByText("Ajustes guardados.")).toBeVisible();
    const banner = page.getByRole("status").filter({ hasText: "El sitio está en modo solo lectura" });
    await expect(banner).toBeVisible();
    expect((await page.request.post(`${origin}/communities/noticias/posts`, { headers: userHeaders, data: { title: "Bloqueado QA" } })).status()).toBe(403);
    expect((await page.request.post(`${origin}/posts/${id}/comments`, { headers: userHeaders, data: { body: "Bloqueado QA" } })).status()).toBe(403);
    expect((await page.request.post(`${origin}/communities/noticias/posts`, { headers: adminHeaders, data: { title: "Aviso QA administrador" } })).status()).toBe(201);
    await toggle.uncheck();
    await page.getByRole("button", { name: "Guardar ajustes" }).click();
    await expect(banner).toHaveCount(0);
    expect((await page.request.post(`${origin}/posts/${id}/comments`, { headers: userHeaders, data: { body: "Restaurado QA" } })).status()).toBe(201);
  } finally {
    expect((await page.request.put(`${origin}/admin/settings`, { headers: adminHeaders, data: original })).ok()).toBeTruthy();
  }
});
