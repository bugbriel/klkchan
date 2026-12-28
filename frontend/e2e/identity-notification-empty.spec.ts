import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:8100/api/v1";
const csrf = { "X-KLK-CSRF": "1" };

test("empty notifications and unread filter agree in page and panel", async ({ page, request }) => {
  const username = `emptyqa${Date.now()}`;
  const password = "QA-test-password-1";
  const registered = await request.post(`${api}/auth/register`, { headers: csrf, data: { username, email: `${username}@example.com`, password } });
  expect(registered.status()).toBe(201);
  const login = async (name: string) => {
    const response = await request.post(`${api}/auth/token`, { headers: csrf, form: { username: name, password } });
    expect(response.status()).toBe(200);
    return (await response.json()).access_token as string;
  };
  const owner = await login(username);
  const actor = await login("viewer_qa");
  const auth = (token: string) => ({ ...csrf, Authorization: `Bearer ${token}` });
  await page.addInitScript(token => localStorage.setItem("klk_token", token), owner);
  await page.goto("/notifications");
  const main = page.locator("main");
  const bell = page.getByRole("button", { name: "Notificaciones, 0 sin leer" });
  await expect(main.getByText("Todo tranquilo por aquí.")).toBeVisible();
  await bell.click();
  const panel = page.locator("#notification-panel");
  await expect(panel.getByText("Todo tranquilo por aquí.")).toBeVisible();
  await bell.click();

  const post = await request.post(`${api}/communities/noticias/posts`, { headers: auth(owner), data: { title: "Notificación vacía QA" } });
  expect(post.status()).toBe(201);
  const { id } = await post.json() as { id: number };
  const comment = await request.post(`${api}/posts/${id}/comments`, { headers: auth(actor), data: { body: "Aviso de prueba" } });
  expect(comment.status()).toBe(201);
  await page.reload();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toBeVisible();
  await main.getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expect(page.getByRole("button", { name: "Notificaciones, 0 sin leer" })).toBeVisible();
  await main.getByRole("button", { name: "No leídas" }).click();
  await expect(main.getByText("Todo tranquilo por aquí.")).toBeVisible();
  await page.getByRole("button", { name: "Notificaciones, 0 sin leer" }).click();
  await panel.getByRole("button", { name: "No leídas" }).click();
  await expect(panel.getByText("Todo tranquilo por aquí.")).toBeVisible();
});
