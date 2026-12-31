import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";
const PASSWORD = "QA-test-password-1";
let count = 0;

async function account(request: APIRequestContext) {
  const name = `ajustes_${Date.now() % 1000000}_${count++}`;
  const created = await request.post(`${origin}/auth/register`, { headers: { "X-KLK-CSRF": "1" }, data: { username: name, email: `${name}@example.com`, password: PASSWORD } });
  expect(created.status()).toBe(201);
  return name;
}
async function fillLogin(page: Page, name: string, password = PASSWORD) {
  await page.getByLabel("Usuario o correo").fill(name);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}
async function signIn(page: Page, name: string) {
  await page.goto("/login");
  await fillLogin(page, name);
  await expect(page.getByRole("button", { name: `Menú de perfil de ${name}` })).toBeVisible();
}
const stored = (page: Page, key: string) => page.evaluate(k => localStorage.getItem(k), key);
const theme = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

test("every tab asks a guest to log in and returns to that same tab", async ({ page, request }) => {
  const name = await account(request);
  for (const tab of ["account", "profile", "preferences"]) {
    await page.goto(`/settings/${tab}`);
    await expect(page).toHaveURL(new RegExp(`/login\\?next=(/|%2F)settings(/|%2F)${tab}$`));
    await fillLogin(page, name);
    await expect(page).toHaveURL(new RegExp(`/settings/${tab}$`));
    await expect(page.locator(".settings-tabs [aria-current=page]")).toHaveAttribute("href", `/settings/${tab}`);
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
  }
});

test("old links open the right tab", async ({ page, request }) => {
  const name = await account(request);
  await signIn(page, name);
  await page.goto("/change-password");
  await expect(page).toHaveURL(/\/settings\/account$/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(page.getByText(`${name}@example.com`)).toBeVisible();
  await page.goto(`/u/${name}?editar=1`);
  await expect(page).toHaveURL(/\/settings\/profile$/);
  // El enlace antiguo hacia otra persona no abre los ajustes propios.
  await page.goto("/u/viewer_qa?editar=1");
  await expect(page.getByRole("heading", { name: "@viewer_qa" })).toBeVisible();
  await expect(page).toHaveURL(/\/u\/viewer_qa\?editar=1$/);
});

test("profile keeps what was typed when saving fails, then confirms and persists", async ({ page, request }) => {
  await signIn(page, await account(request));
  await page.goto("/settings/profile");
  const form = page.getByRole("form", { name: "Editar perfil" });
  await form.getByLabel("Nombre visible").fill("Ana de Santiago");
  await form.getByLabel("Sobre ti").fill("Me gusta el béisbol");
  await page.route("**/users/me", route => route.request().method() === "PATCH" ? route.abort() : route.continue());
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(form.getByRole("alert")).toBeVisible();
  await expect(form.getByLabel("Nombre visible")).toHaveValue("Ana de Santiago");
  await expect(form.getByLabel("Sobre ti")).toHaveValue("Me gusta el béisbol");
  await page.unroute("**/users/me");
  await form.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(form.getByRole("status")).toHaveText("Perfil guardado.");
  await expect(form.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(form.getByLabel("Nombre visible")).toHaveValue("Ana de Santiago");
  await expect(form.getByLabel("Sobre ti")).toHaveValue("Me gusta el béisbol");
});

test("an expired session does not discard the profile being written", async ({ page, request }) => {
  await signIn(page, await account(request));
  await page.goto("/settings/profile");
  await page.getByLabel("Sobre ti").fill("Texto sin guardar");
  await page.route(/\/(users\/me|auth\/refresh)$/, route => route.request().method() === "OPTIONS" ? route.continue() : route.fulfill({
    status: 401, json: { detail: "Sesión inválida" },
    headers: { "Access-Control-Allow-Origin": "http://localhost:3100", "Access-Control-Allow-Credentials": "true" },
  }));
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Tu sesión se cerró.")).toBeVisible();
  await expect(page).toHaveURL(/\/settings\/profile$/);
  await expect(page.getByLabel("Sobre ti")).toHaveValue("Texto sin guardar");
  await expect(page.locator(".settings").getByRole("link", { name: "Inicia sesión" })).toHaveAttribute("href", "/login?next=/settings/profile");
});

test("password shows errors without losing the form, confirms, and the new one works", async ({ page, request }) => {
  const name = await account(request);
  await signIn(page, name);
  await page.goto("/settings/account");
  const old = page.getByLabel("Contraseña actual", { exact: true });
  await old.fill("equivocada-123");
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("Nueva-sintetica-123");
  await page.getByLabel("Confirmar contraseña", { exact: true }).fill("Nueva-sintetica-123");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.locator(".settings").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Nueva contraseña", { exact: true })).toHaveValue("Nueva-sintetica-123");
  await old.fill(PASSWORD);
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.locator(".settings").getByRole("status")).toContainText("Contraseña cambiada");
  await expect(page.getByText(`${name}@example.com`)).toHaveCount(0);
  await page.getByRole("link", { name: "Volver a Entrar" }).click();
  await fillLogin(page, name, "Nueva-sintetica-123");
  await expect(page).toHaveURL(/\/settings\/account$/);
});

test("preferences confirm, persist, and match the quick controls both ways", async ({ page, request }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signIn(page, await account(request));
  await page.goto("/settings/preferences");
  const group = (name: string) => page.getByRole("group", { name });
  await expect(group("Tema").getByLabel("Automático")).toBeChecked();
  await group("Tema").getByLabel("Oscuro").check();
  await expect(group("Tema").getByRole("status")).toHaveText("Cambio guardado.");
  await expect(page.getByRole("button", { name: "Tema claro" })).toBeVisible();
  await group("Vista del feed").getByLabel("Compacta").check();
  await expect(group("Vista del feed").getByRole("status")).toHaveText("Cambio guardado.");
  await page.reload();
  await expect(group("Tema").getByLabel("Oscuro")).toBeChecked();
  await expect(group("Vista del feed").getByLabel("Compacta")).toBeChecked();
  expect(await theme(page)).toBe("dark");

  // Del control rápido a Ajustes.
  await page.getByRole("button", { name: "Tema claro" }).click();
  await expect(group("Tema").getByLabel("Claro")).toBeChecked();
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Vista compacta" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Vista de tarjetas" }).click();
  await page.goto("/settings/preferences");
  await expect(group("Vista del feed").getByLabel("Tarjetas")).toBeChecked();

  // Automático sigue al dispositivo mientras la página está abierta.
  await group("Tema").getByLabel("Automático").check();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(() => theme(page)).toBe("dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect.poll(() => theme(page)).toBe("light");
  expect(await stored(page, "klk_theme")).toBeNull();

  await group("Idioma").getByLabel("English").check();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(group("Language").getByRole("status")).toHaveText("Change saved.");
  await page.reload();
  await expect(group("Language").getByLabel("English")).toBeChecked();
  await page.getByRole("button", { name: "Ver en español" }).first().click();
  await expect(group("Idioma").getByLabel("Español")).toBeChecked();
});

test("a preference the browser cannot store says so and still applies", async ({ page, request }) => {
  await signIn(page, await account(request));
  await page.goto("/settings/preferences");
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("lleno"); }; });
  const group = page.getByRole("group", { name: "Tema" });
  await group.getByLabel("Oscuro").check();
  await expect(group.getByRole("alert")).toBeVisible();
  await expect(group.getByLabel("Oscuro")).toBeChecked();
  expect(await theme(page)).toBe("dark");
});

test("saved theme, language and view never flash another value while loading", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    localStorage.setItem("klk_theme", "dark"); localStorage.setItem("klk_view", "compact"); localStorage.setItem("klk_lang", "en");
    const seen = new Set<string>(); (window as unknown as { seen: Set<string> }).seen = seen;
    const sample = () => {
      const root = document.documentElement;
      if (document.body && root) {
        seen.add(`theme:${root.dataset.theme}`);
        const visible = (el: Element | null) => !!el && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
        const pressed = document.querySelector(".view-toggle [aria-pressed=true]");
        if (visible(pressed)) seen.add(`view:${pressed!.getAttribute("title")}`);
        const toggle = document.querySelector(".theme-toggle");
        if (visible(toggle)) seen.add(`toggle:${toggle!.getAttribute("aria-label")}`);
      }
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  for (let i = 0; i < 3; i++) {
    await page.goto("/");
    await expect(page.locator(".view-toggle")).toBeVisible();
    await expect(page.locator(".feed-list .post-card, .feed-state").first()).toBeVisible();
    expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen].sort())).toEqual(["theme:dark", "toggle:Switch to light theme", "view:Compact"]);
  }
});

test("the menu shows settings right above log out and fits without scrolling on a laptop", async ({ page, request }, info) => {
  // Admin con medalla: el menú más largo posible.
  const signed = await request.post(`${origin}/auth/token`, { form: { username: "admin_qa", password: PASSWORD }, headers: { "X-KLK-CSRF": "1" } });
  const headers = { Authorization: `Bearer ${(await signed.json()).access_token}`, "X-KLK-CSRF": "1" };
  await request.post(`${origin}/communities`, { headers, data: { slug: `menu-${Date.now() % 1000000}`, name: "Menú largo" } });
  await signIn(page, "admin_qa");
  await page.getByRole("button", { name: "Menú de perfil de admin_qa" }).click();
  const panel = page.locator("#profile-panel");
  await expect(panel.getByRole("link", { name: "Mis medallas" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Editar perfil" })).toHaveCount(0);
  await expect(panel.getByRole("link", { name: "Cambiar contraseña" })).toHaveCount(0);
  await expect(panel.locator("a:has(+ button)")).toHaveText("Ajustes");
  // 768 es la pantalla; con la barra de tareas y las del navegador quedan unos 600.
  for (const height of [768, 600]) {
    await page.setViewportSize({ width: 1366, height });
    const size = await panel.evaluate(el => ({ client: el.clientHeight, scroll: el.scrollHeight, bottom: el.getBoundingClientRect().bottom }));
    expect(size.scroll, `alto ${height}: ${JSON.stringify(size)}`).toBeLessThanOrEqual(size.client);
    expect(size.bottom).toBeLessThanOrEqual(height);
    await page.screenshot({ path: info.outputPath(`menu-${height}.png`) });
  }
});

test("tabs and options work with the keyboard, on phones and in dark theme", async ({ page, request }, info) => {
  await signIn(page, await account(request));
  await page.goto("/settings/account");
  const tab = page.locator(".settings-tabs").getByRole("link", { name: "Preferencias" });
  await tab.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings\/preferences$/);
  await page.getByRole("group", { name: "Tema" }).getByLabel("Oscuro").focus();
  await page.keyboard.press("Space");
  await expect.poll(() => theme(page)).toBe("dark");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => theme(page)).toBe("light");
  for (const mode of ["light", "dark"]) {
    await page.evaluate(m => localStorage.setItem("klk_theme", m), mode);
    for (const section of ["account", "profile", "preferences"]) for (const width of [360, 1366]) {
      await page.setViewportSize({ width, height: 768 });
      await page.goto(`/settings/${section}`);
      await expect(page.locator(".settings .panel").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${section} a ${width}`).toBe(true);
      await page.screenshot({ path: info.outputPath(`${section}-${width}-${mode}.png`), fullPage: true });
    }
  }
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  test("the profile menu stays big enough to tap, also on a tablet or a phone held sideways", async ({ page }) => {
    const auth = await page.request.post("http://127.0.0.1:8100/api/v1/auth/token", { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
    const { access_token } = await auth.json() as { access_token: string };
    await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
    await page.goto("/settings/account");
    await page.locator("[aria-controls=profile-panel]").click();
    for (const item of await page.locator("#profile-panel .profile-menu-item").all()) {
      await item.scrollIntoViewIfNeeded();
      expect((await item.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    }
  });
});
