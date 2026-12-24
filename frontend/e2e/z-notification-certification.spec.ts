import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";
const cors = { "Access-Control-Allow-Origin": "http://localhost:3100", "Access-Control-Allow-Credentials": "true", "Access-Control-Expose-Headers": "Retry-After" };
const headers = (token: string) => ({ Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" });
async function token(request: APIRequestContext, username: string) {
  const response = await request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  expect(response.status()).toBe(200);
  return (await response.json()).access_token as string;
}
async function prepare(request: APIRequestContext, quantity = 1, anonymous = false) {
  const owner = await token(request, "advertiser_qa"), actor = await token(request, "viewer_qa");
  expect((await request.post(`${origin}/notifications/read`, { headers: headers(owner) })).status()).toBe(204);
  const post = await request.post(`${origin}/communities/noticias/posts`, { headers: headers(owner), data: { title: "Prueba de certificación", body: "test" } });
  expect(post.status()).toBe(201);
  const id = (await post.json()).id;
  const comment = () => request.post(`${origin}/posts/${id}/comments`, { headers: headers(actor), data: { body: "Texto de prueba", is_anonymous: anonymous } });
  for (let i = 0; i < quantity; i++) expect((await comment()).status()).toBe(201);
  return { owner, actor, comment };
}
async function start(page: Page, access: string) {
  await page.addInitScript(t => localStorage.setItem("klk_token", t), access);
  await page.goto("/notifications");
}

test("anonymous notifications expose no actor in API, page, panel or accessible names", async ({ page, request }) => {
  const { owner } = await prepare(request, 1, true);
  const response = await request.get(`${origin}/notifications?unread_only=true`, { headers: headers(owner) });
  const notices = await response.json();
  expect(notices).toHaveLength(1);
  expect(JSON.stringify(notices)).not.toContain("viewer_qa");
  expect(notices[0]).not.toHaveProperty("actor_id");
  await start(page, owner);
  const main = page.locator("main");
  await expect(page.getByRole("button", { name: /Notificaciones, \d+ sin leer/ })).toBeVisible();
  await main.getByRole("button", { name: "No leídas" }).click();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(1); // espera a que cargue el filtro
  expect((await main.innerText()).toLowerCase()).not.toContain("viewer_qa");
  await page.getByRole("button", { name: /Notificaciones, 1 sin leer/ }).click();
  const panel = page.locator("#notification-panel");
  await panel.getByRole("button", { name: "No leídas" }).click();
  await expect(panel.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(1); // espera a que cargue el filtro
  expect((await panel.innerText()).toLowerCase()).not.toContain("viewer_qa");
  expect((await panel.evaluate(el => el.outerHTML)).toLowerCase()).not.toContain("viewer_qa");
});

test("controlled polling preserves loaded pages and updates the count", async ({ page, request }) => {
  const { owner, comment } = await prepare(request, 35);
  await page.clock.install();
  await start(page, owner);
  const main = page.locator("main");
  await expect(page.getByRole("button", { name: /Notificaciones, \d+ sin leer/ })).toBeVisible();
  await main.getByRole("button", { name: "No leídas" }).click();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(30);
  await main.getByRole("button", { name: "Cargar más" }).click();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(35);
  expect((await comment()).status()).toBe(201);
  const refreshed = page.waitForResponse(r => r.url().includes("/notifications/unread-count") && r.request().method() === "GET");
  await page.clock.runFor(45000);
  await refreshed;
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(36);
  await expect(page.getByRole("button", { name: /Notificaciones, 36 sin leer/ })).toBeVisible();
});

test("an in-flight refresh is shared by focus and panel opening", async ({ page, request }) => {
  const { owner } = await prepare(request);
  await start(page, owner);
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  let started!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let lists = 0;
  await page.route("**/api/v1/notifications?**", async route => { lists++; started(); await gate; await route.continue().catch(() => {}); });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await entered;
  await page.getByRole("button", { name: /Notificaciones, 1 sin leer/ }).click();
  await page.evaluate(() => { window.dispatchEvent(new Event("focus")); window.dispatchEvent(new Event("focus")); });
  expect(lists).toBe(1);
  const finished = page.waitForResponse(r => r.url().includes("/notifications?limit=") && r.status() === 200);
  release(); await finished;
  await expect(page.locator("#notification-panel")).toContainText("Comentaron tu publicación");
});

for (const status of [403, 404, 500, 503]) {
  test(`HTTP ${status} exposes an error and recovers on retry`, async ({ page, request }) => {
    const { owner } = await prepare(request);
    let failures = 0;
    await page.route("**/api/v1/notifications?**", async route => {
      if (!failures++) await route.fulfill({ status, headers: cors, json: { detail: "error de prueba" } });
      else await route.continue();
    });
    await start(page, owner);
    await expect(page.locator("main").getByRole("alert")).toBeVisible();
    await page.locator("main").getByRole("button", { name: "Reintentar" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
    expect(failures).toBe(2);
  });
}

test("network failure clears loading and allows recovery", async ({ page, request }) => {
  const { owner } = await prepare(request);
  let calls = 0;
  await page.route("**/api/v1/notifications?**", async route => { if (!calls++) await route.abort("internetdisconnected"); else await route.continue(); });
  await start(page, owner);
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.locator("main").getByRole("status")).toHaveCount(0);
  await page.locator("main").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  expect(calls).toBe(2);
});

test("logout aborts pending notifications and a new account never sees the old feed", async ({ page, request }) => {
  const { actor } = await prepare(request);
  expect((await request.post(`${origin}/notifications/read`, { headers: headers(actor) })).status()).toBe(204);
  await page.goto("/login");
  const login = async (name: string) => {
    // "Entrar" en la cabecera solo sale con la página ya interactiva.
    await expect(page.locator("header").getByRole("link", { name: "Entrar" })).toBeVisible();
    await page.getByLabel("Usuario o correo").fill(name);
    await page.getByLabel("Contraseña", { exact: true }).fill("QA-test-password-1");
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page.locator("header").getByRole("button", { name: `Menú de perfil de ${name}` })).toBeVisible();
  };
  await login("advertiser_qa");
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  const owner = await page.evaluate(() => localStorage.getItem("klk_token"));
  let started!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let oldRequestCancelled = false;
  page.on("requestfailed", req => { if (req.url().includes("/notifications?limit=") && req.headers().authorization === `Bearer ${owner}`) oldRequestCancelled = true; });
  await page.route("**/api/v1/notifications?**", async route => {
    if (route.request().headers().authorization === `Bearer ${owner}`) { started(); await gate; await route.fulfill({ status: 401, headers: cors, json: { detail: "expired" } }).catch(() => {}); }
    else await route.continue();
  });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await entered;
  await page.getByRole("button", { name: "Menú de perfil de advertiser_qa" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login/);
  await login("viewer_qa");
  release();
  await expect.poll(() => oldRequestCancelled).toBe(true);
  await expect(page.getByRole("button", { name: /Notificaciones, 0 sin leer/ })).toBeVisible();
  await page.goto("/notifications");
  await expect(page.getByText("Todo tranquilo por aquí.")).toBeVisible();
  await page.reload();
  await expect(page.locator("header").getByRole("button", { name: "Menú de perfil de viewer_qa" })).toBeVisible();
  await expect(page.getByText("Todo tranquilo por aquí.")).toBeVisible();
});

test("429 honors Retry-After before permitting a retry", async ({ page, request }) => {
  const { owner } = await prepare(request);
  await page.clock.install();
  let calls = 0;
  await page.route("**/api/v1/notifications?**", async route => {
    if (!calls++) await route.fulfill({ status: 429, headers: { ...cors, "Retry-After": "5" }, json: { detail: "limit" } });
    else await route.continue();
  });
  await start(page, owner);
  const alert = page.locator("main").getByRole("alert");
  await expect(alert).toContainText("Demasiadas solicitudes");
  await alert.getByRole("button", { name: "Reintentar" }).click();
  expect(calls).toBe(1);
  await page.clock.runFor(5000);
  await alert.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  expect(calls).toBe(2);
});

test("polling pauses while hidden and resumes on visibility and focus", async ({ page, request }) => {
  const { owner } = await prepare(request);
  await page.clock.install();
  await start(page, owner);
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  let counts = 0;
  page.on("request", req => { if (req.url().endsWith("/notifications/unread-count")) counts++; });
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  await page.clock.runFor(90000);
  expect(counts).toBe(0);
  const resumed = page.waitForResponse(r => r.url().endsWith("/notifications/unread-count"));
  const resumedList = page.waitForResponse(r => r.url().includes("/notifications?limit="));
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: false }); document.dispatchEvent(new Event("visibilitychange")); });
  await resumed;
  // La lista puede llegar después del contador: mientras carga, otro "focus" se une a la misma petición.
  await (await resumedList).finished();
  await page.waitForTimeout(300);
  expect(counts).toBe(1);
  const focused = page.waitForResponse(r => r.url().endsWith("/notifications/unread-count"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await focused;
  await page.waitForTimeout(500);
  expect(counts).toBe(2);
  const nextPoll = page.waitForResponse(r => r.url().endsWith("/notifications/unread-count"));
  await page.clock.runFor(45000);
  await nextPoll;
  expect(counts).toBe(3);
});

test("a timed out request leaves loading and can be retried", async ({ page, request }) => {
  const { owner } = await prepare(request);
  await page.clock.install();
  let started!: () => void, release!: () => void;
  const entered = new Promise<void>(resolve => { started = resolve; });
  const gate = new Promise<void>(resolve => { release = resolve; });
  let calls = 0;
  await page.route("**/api/v1/notifications?**", async route => {
    if (!calls++) { started(); await gate; await route.continue().catch(() => {}); }
    else await route.continue();
  });
  await start(page, owner);
  await entered;
  await page.clock.runFor(15000);
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.locator("main").getByRole("status")).toHaveCount(0);
  release();
  await page.locator("main").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  expect(calls).toBe(2);
});

test("panel, page, filters and backend agree after reads and a new notification", async ({ page, context, request }) => {
  const { owner, comment } = await prepare(request, 2);
  await context.addInitScript(t => localStorage.setItem("klk_token", t), owner);
  await page.clock.install();
  await page.goto("/notifications");
  const main = page.locator("main");
  await expect(page.getByRole("button", { name: /Notificaciones, 2 sin leer/ })).toBeVisible();
  await page.getByRole("button", { name: /Notificaciones, 2 sin leer/ }).click();
  const panel = page.locator("#notification-panel");
  await panel.getByRole("button", { name: "No leídas" }).click();
  await expect(panel.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(2);
  await panel.getByRole("button", { name: "Marcar como leída" }).first().click();
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  expect((await (await request.get(`${origin}/notifications/unread-count`, { headers: headers(owner) })).json()).count).toBe(1);
  await page.keyboard.press("Escape");
  await main.getByRole("button", { name: "No leídas" }).click();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(1);
  await main.getByRole("button", { name: "Marcar todas como leídas" }).click();
  await expect(page.getByRole("button", { name: /Notificaciones, 0 sin leer/ })).toBeVisible();
  expect((await (await request.get(`${origin}/notifications/unread-count`, { headers: headers(owner) })).json()).count).toBe(0);
  expect((await comment()).status()).toBe(201);
  const refreshed = page.waitForResponse(r => r.url().endsWith("/notifications/unread-count"));
  await page.clock.runFor(45000);
  await refreshed;
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  await expect(main.getByRole("button", { name: /Comentaron tu publicación/ })).toHaveCount(1);
  const second = await context.newPage();
  await second.goto("/notifications");
  await expect(second.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  await page.goto("/");
  await page.goto("/notifications");
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Notificaciones, 1 sin leer/ })).toBeVisible();
});
