import { test, expect } from "@playwright/test";

test("notification flow with real backend", async ({ page, request }, testInfo) => {
  const origin = "http://127.0.0.1:8100/api/v1";
  async function token(username: string) {
    const response = await request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).access_token as string;
  }
  const ana = await token("advertiser_qa");
  const beto = await token("viewer_qa");
  const headers = (t: string) => ({ Authorization: `Bearer ${t}`, "X-KLK-CSRF": "1" });
  const post = await request.post(`${origin}/communities/noticias/posts`, { headers: headers(ana), data: { title: "Notificación de prueba", body: "Contenido" } });
  expect(post.status()).toBe(201);
  const postId = (await post.json()).id;
  const comment = await request.post(`${origin}/posts/${postId}/comments`, { headers: headers(beto), data: { body: "Comentario de prueba", is_anonymous: true } });
  expect(comment.status()).toBe(201);
  const commentId = (await comment.json()).id;
  await page.addInitScript(t => localStorage.setItem("klk_token", t), ana);
  await page.goto("/notifications");
  const bell = page.getByRole("button", { name: /Notificaciones, 1 sin leer/ });
  await expect(bell).toBeVisible();
  await bell.click();
  await expect(page.locator("#notification-panel")).toContainText("Comentaron tu publicación");
  for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: testInfo.outputPath(`panel-${width}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
  await bell.click();
  await page.locator("#notification-panel").getByRole("button", { name: /Comentaron tu publicación/ }).click();
  await expect(page).toHaveURL(new RegExp(`/post/${postId}#comment-${commentId}$`));
  await expect(page.locator(`#comment-${commentId}`)).toBeFocused();
  await expect(page.locator(`#comment-${commentId}`)).toHaveClass(/notification-target/);
  await expect(page.getByRole("button", { name: /Notificaciones, 0 sin leer/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Notificaciones, 0 sin leer/ })).toBeVisible();
  await page.goto("/notifications");
  await page.getByRole("button", { name: "No leídas" }).click();
  await expect(page.getByText("Todo tranquilo por aquí.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("empty.png") });
});

test("unread pagination remains complete across refresh and new comments", async ({ page, request }) => {
  const origin = "http://127.0.0.1:8100/api/v1";
  const login = async (username: string) => (await (await request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } })).json()).access_token as string;
  const ana = await login("advertiser_qa"), beto = await login("viewer_qa");
  const headers = (token: string) => ({ Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" });
  const created = await request.post(`${origin}/communities/noticias/posts`, { headers: headers(ana), data: { title: "Paginación de avisos", body: "Prueba" } });
  expect(created.status()).toBe(201);
  const id = (await created.json()).id;
  for (let i = 0; i < 125; i++) {
    const response = await request.post(`${origin}/posts/${id}/comments`, { headers: headers(beto), data: { body: `Comentario ${i}` } });
    expect(response.status()).toBe(201);
  }
  const recent = await (await request.get(`${origin}/notifications?limit=15`, { headers: headers(ana) })).json();
  for (const notification of recent) expect((await request.post(`${origin}/notifications/${notification.id}/read`, { headers: headers(ana) })).status()).toBe(204);
  await page.addInitScript(t => localStorage.setItem("klk_token", t), ana);
  await page.goto("/notifications");
  await expect(page.getByRole("button", { name: /Notificaciones, \d+ sin leer/ })).toBeVisible();
  await page.getByRole("button", { name: "No leídas" }).click();
  await expect(page.getByRole("button", { name: "No leídas" })).toHaveAttribute("aria-pressed", "true");
  const main = page.locator("main");
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(30);
  for (let i = 0; i < 3; i++) await main.getByRole("button", { name: "Cargar más" }).click();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(110);
  await request.post(`${origin}/posts/${id}/comments`, { headers: headers(beto), data: { body: "Nuevo" } });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(111);
  await expect(page.getByRole("button", { name: /Notificaciones, 111 sin leer/ })).toBeVisible();
  await main.getByRole("button", { name: "Todas", exact: true }).click();
  await main.getByRole("button", { name: "No leídas" }).click();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(111);
});

test("read all propagates between tabs and later notifications remain unread", async ({ page, context, request }) => {
  const origin = "http://127.0.0.1:8100/api/v1";
  const login = async (username: string) => (await (await request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } })).json()).access_token as string;
  const ana = await login("advertiser_qa"), beto = await login("viewer_qa");
  const headers = (token: string) => ({ Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" });
  await request.post(`${origin}/notifications/read`, { headers: headers(ana) });
  const post = await request.post(`${origin}/communities/noticias/posts`, { headers: headers(ana), data: { title: "Dos pestañas", body: "Prueba" } });
  const id = (await post.json()).id;
  const comment = () => request.post(`${origin}/posts/${id}/comments`, { headers: headers(beto), data: { body: "Hola" } });
  expect((await comment()).status()).toBe(201);
  await context.addInitScript(t => localStorage.setItem("klk_token", t), ana);
  await page.goto("/notifications");
  const other = await context.newPage();
  await other.goto("/notifications");
  await expect(page.getByText("1 sin leer", { exact: true })).toBeVisible();
  await page.locator("main").getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expect(page.getByText("0 sin leer", { exact: true })).toBeVisible();
  await other.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(other.getByText("0 sin leer", { exact: true })).toBeVisible();
  expect((await comment()).status()).toBe(201);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("1 sin leer", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^\d+ sin leer$/)).toBeVisible();
});

test("notification request failure can be retried", async ({ page, request }) => {
  const response = await request.post("http://127.0.0.1:8100/api/v1/auth/token", { form: { username: "advertiser_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const token = (await response.json()).access_token;
  await page.addInitScript(t => localStorage.setItem("klk_token", t), token);
  let failed = false;
  await page.route("**/api/v1/notifications?**", async route => {
    if (!failed) { failed = true; await route.fulfill({ status: 503, json: { detail: "Servicio no disponible" } }); }
    else await route.continue();
  });
  await page.goto("/notifications");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await page.locator("main").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("1 sin leer", { exact: true })).toBeVisible();
});
