import { test, expect, request, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";

async function waitForLoginHydration(page: Page) {
  await expect.poll(() => page.locator('form:has(#login-password)').evaluate(el => Object.keys(el).some(key => key.startsWith('__reactProps')))).toBe(true);
}

async function login(page: Page) {
  const id = randomBytes(5).toString("hex");
  const username = `qa${id}`;
  const password = randomBytes(18).toString("base64url");
  const created = await page.request.post("http://127.0.0.1:8100/api/v1/auth/register", {
    data: { username, email: `${username}@example.com`, password },
  });
  expect(created.status()).toBe(201);
  await page.goto("/login");
  await waitForLoginHydration(page);
  await page.getByLabel("Usuario o correo").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).evaluate((input: HTMLInputElement, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: `Menú de perfil de ${username}` })).toBeVisible();
  return username;
}

async function requireLocks(page: Page) {
  await page.goto("/login");
  const supported = await page.evaluate(() => Boolean(navigator.locks));
  test.skip(!supported, "Web Locks no disponible: la autenticación falla de forma cerrada");
}

test("detects Web Locks support", async ({ page }, info) => {
  await page.goto("/login");
  console.log(`${info.project.name}: Web Locks ${await page.evaluate(() => Boolean(navigator.locks)) ? "available" : "unavailable"}`);
});

test("without Web Locks login fails closed without contacting the server", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "locks", { configurable: true, value: undefined }));
  await page.goto("/login");
  await waitForLoginHydration(page);
  let calls = 0;
  page.on("request", req => { if (req.url().endsWith("/auth/token")) calls++; });
  await page.getByLabel("Usuario o correo").fill("fixture");
  await page.getByLabel("Contraseña", { exact: true }).fill("fixture-only");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.locator('form [role="alert"]')).toContainText("no permite coordinar");
  expect(calls).toBe(0);
  expect(await page.evaluate(() => localStorage.getItem("klk_token"))).toBeNull();
});

test("without Web Locks logout reports that server revocation is unconfirmed", async ({ page }) => {
  await requireLocks(page);
  const username = await login(page);
  const token = await page.evaluate(() => localStorage.getItem("klk_token"));
  await page.evaluate(() => Object.defineProperty(navigator, "locks", { configurable: true, value: undefined }));
  const notice = page.waitForEvent("dialog").then(async dialog => {
    expect(dialog.message()).toContain("No se pudo confirmar");
    await dialog.accept();
  });
  await page.getByRole("button", { name: `Menú de perfil de ${username}` }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await notice;
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem("klk_token"))).toBeNull();
  const status = await page.evaluate(async value => (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${value}` } })).status, token);
  expect(status).toBe(200);
});

test("profile menu logout revokes the session and synchronizes tabs", async ({ page, context }) => {
  await requireLocks(page);
  const username = await login(page);
  const oldToken = await page.evaluate(() => localStorage.getItem("klk_token"));
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("button", { name: `Menú de perfil de ${username}` })).toBeVisible();
  await page.getByRole("button", { name: `Menú de perfil de ${username}` }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(second.getByRole("button", { name: `Menú de perfil de ${username}` })).toHaveCount(0);
  expect(await second.evaluate(() => localStorage.getItem("klk_token"))).toBeNull();
  const status = await second.evaluate(async token => (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${token}` } })).status, oldToken);
  expect(status).toBe(401);
});

test("network failure reports that server revocation was not confirmed", async ({ page }) => {
  await requireLocks(page);
  const username = await login(page);
  await page.route("**/api/v1/auth/logout", route => route.abort());
  const notice = page.waitForEvent("dialog");
  await page.getByRole("button", { name: `Menú de perfil de ${username}` }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  const dialog = await notice;
  expect(dialog.message()).toContain("No se pudo confirmar");
  await dialog.accept();
  await expect(page).toHaveURL(/\/login/);
});

test("stale cookie after refresh revokes the intended session", async ({ page, context }) => {
  await requireLocks(page);
  const username = await login(page);
  const token = await page.evaluate(() => localStorage.getItem("klk_token"));
  const upstream = await request.newContext({ storageState: await context.storageState() });
  try {
    expect((await upstream.post("http://localhost:8100/api/v1/auth/refresh", { headers: { Origin: "http://localhost:3100", "X-KLK-CSRF": "1" } })).status()).toBe(200);
    await page.getByRole("button", { name: `Menú de perfil de ${username}` }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);
    const after = await page.evaluate(async value => (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${value}` } })).status, token);
    expect(after).toBe(401);
    expect((await upstream.post("http://localhost:8100/api/v1/auth/refresh", { headers: { Origin: "http://localhost:3100", "X-KLK-CSRF": "1" } })).status()).toBe(401);
  } finally { await upstream.dispose(); }
});

test("a mismatched token and cookie preserve two independent sessions", async ({ page, browser }) => {
  await requireLocks(page);
  await login(page);
  const tokenA = await page.evaluate(() => localStorage.getItem("klk_token"));
  const other = await browser.newContext();
  try {
    const pageB = await other.newPage();
    await login(pageB);
    const status = await pageB.evaluate(async token => (await fetch("http://localhost:8100/api/v1/auth/logout", { method: "POST", credentials: "include", headers: { Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" } })).status, tokenA);
    expect(status).toBe(409);
    for (const p of [page, pageB]) {
      const result = await p.evaluate(async () => (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${localStorage.getItem("klk_token")}` } })).status);
      expect(result).toBe(200);
    }
  } finally { await other.close(); }
});

test("expired token does not revoke the session indicated by its cookie", async ({ page }) => {
  await requireLocks(page);
  await login(page);
  const token = await page.evaluate(() => localStorage.getItem("klk_token"));
  const fixture = await page.request.get("http://localhost:8100/__qa/expired-token", { headers: { Authorization: `Bearer ${token}` } });
  expect(fixture.status()).toBe(200);
  const expired = (await fixture.json()).token as string;
  const statuses = await page.evaluate(async ({ expiredToken, validToken }) => {
    const logout = await fetch("http://localhost:8100/api/v1/auth/logout", { method: "POST", credentials: "include", headers: { Authorization: `Bearer ${expiredToken}`, "X-KLK-CSRF": "1" } });
    const me = await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${validToken}` } });
    return [logout.status, me.status];
  }, { expiredToken: expired, validToken: token });
  expect(statuses).toEqual([409, 200]);
});

test("logout waits for an in-flight refresh and revokes the rotated session", async ({ page, context }) => {
  await requireLocks(page);
  const username = await login(page);
  const token = await page.evaluate(() => localStorage.getItem("klk_token"));
  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByRole("button", { name: `Menú de perfil de ${username}` })).toBeVisible();
  const upstream = await request.newContext({ storageState: await context.storageState() });
  let release!: () => void, committed!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const rotationCommitted = new Promise<void>(resolve => { committed = resolve; });
  let first = true;
  await other.route("**/users/me", async route => {
    if (first) {
      first = false;
      await route.fulfill({ status: 401, headers: { "Access-Control-Allow-Origin": "http://localhost:3100", "Access-Control-Allow-Credentials": "true" }, json: { detail: "synthetic" } });
    } else await route.continue();
  });
  await other.route("**/auth/refresh", async route => {
    const response = await upstream.post(route.request().url(), { headers: { Origin: "http://localhost:3100", "X-KLK-CSRF": "1" } });
    expect(response.status()).toBe(200);
    committed();
    await blocked;
    await route.fulfill({ response });
  });
  try {
    const reloading = other.reload();
    await rotationCommitted;
    await page.getByRole("button", { name: `Menú de perfil de ${username}` }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect.poll(async () => page.evaluate(async () => (await navigator.locks.query()).pending?.filter(item => item.name === "klk-auth-cookie").length ?? 0)).toBeGreaterThan(0);
    release();
    await reloading;
    await expect(page).toHaveURL(/\/login/);
    const status = await page.evaluate(async value => (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${value}` } })).status, token);
    expect(status).toBe(401);
    expect((await upstream.post("http://localhost:8100/api/v1/auth/refresh", { headers: { Origin: "http://localhost:3100", "X-KLK-CSRF": "1" } })).status()).toBe(401);
  } finally { release(); await upstream.dispose(); }
});

test("simultaneous logout across tabs revokes the server session", async ({ page, context }) => {
  await requireLocks(page);
  const username = await login(page);
  const token = await page.evaluate(() => localStorage.getItem("klk_token"));
  const other = await context.newPage();
  await other.goto("/");
  for (const p of [page, other]) await p.getByRole("button", { name: `Menú de perfil de ${username}` }).click();
  let release!: () => void, arrived!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const requestArrived = new Promise<void>(resolve => { arrived = resolve; });
  await page.route("**/auth/logout", async route => { arrived(); await blocked; await route.continue(); });
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await requestArrived;
  await other.getByRole("button", { name: "Cerrar sesión" }).click();
  release();
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem("klk_token"))).toBeNull();
  const status = await page.evaluate(async value => (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${value}` } })).status, token);
  expect(status).toBe(401);
});
