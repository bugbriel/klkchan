import { test, expect, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const user = { id: 1, username: "negocio_qa", email: "qa@example.com", karma: 0, post_count: 0, comment_count: 0, level: "Novato", badges: [], created_at: "2026-01-01T00:00:00Z" };

async function mockApi(page: Page, authenticated = false) {
  if (authenticated) await page.addInitScript(() => localStorage.setItem("klk_token", "qa-test-token"));
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/token")) return route.fulfill({ json: { access_token: "qa-test-token", token_type: "bearer" } });
    if (path.endsWith("/auth/register")) return route.fulfill({ status: 201, json: user });
    if (path.endsWith("/users/me")) return route.fulfill({ json: user });
    if (path.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    return route.fulfill({ json: [] });
  });
}

for (const mobile of [false, true]) {
  for (const authenticated of [false, true]) {
    const name = `${mobile ? "mobile" : "desktop"}-${authenticated ? "session" : "guest"}`;
    test(`Ads layout, keyboard and session: ${name}`, async ({ page }) => {
      await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
      await mockApi(page, authenticated);
      await page.goto("/ads");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anuncia tu negocio en las comunidades de KLKCHAN");
      const access = page.getByRole("region", { name: "Tu comunidad. Tu próximo cliente." });
      const preview = page.getByRole("region", { name: "Así podría verse tu anuncio · ejemplo" });
      const primary = authenticated ? page.getByRole("button", { name: "Continuar como @negocio_qa" }) : page.getByRole("link", { name: "Iniciar sesión", exact: true });
      await expect(primary).toBeVisible();
      await expect(page.getByRole("button", { name: "Visitar sitio" })).toBeDisabled();
      await expect(page.getByText("Patrocinado", { exact: true })).toBeVisible();
      expect(await page.locator('img[src="/ads/coffee-example.svg"]').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      const a = (await access.boundingBox())!;
      const p = (await preview.boundingBox())!;
      if (mobile) expect(a.y + a.height).toBeLessThan(p.y);
      else expect(p.x + p.width).toBeLessThan(a.x);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const nav = mobile ? page.locator("nav").last() : page.locator("header");
      await expect(nav.getByRole("link", { name: "Anunciar", exact: true })).toBeVisible();
      await expect(nav.getByRole("link", { name: "Anunciar", exact: true })).toHaveAttribute("href", "/ads");
      if (mobile) await expect(page.locator("header").getByRole("link", { name: "Anunciar", exact: true })).toBeHidden();
      // Reach the access action using only Tab, rather than programmatic focus.
      let reached = false;
      for (let i = 0; i < 25; i++) {
        await page.keyboard.press("Tab");
        if (await primary.evaluate(el => el === document.activeElement)) { reached = true; break; }
      }
      expect(reached).toBe(true);
      expect(await primary.evaluate(el => getComputedStyle(el).outlineStyle)).toBe("solid");
      await mkdir("qa-artifacts", { recursive: true });
      await page.screenshot({ path: `qa-artifacts/ads-${name}.png`, fullPage: true });
      await page.keyboard.press("Enter");
      if (authenticated) await expect(page.getByRole("status")).toContainText("La creación de campañas todavía no está disponible");
      else await expect(page).toHaveURL(url => url.pathname === "/login" && url.searchParams.get("next") === "/ads");
      if (mobile) {
        await page.setViewportSize({ width: 320, height: 740 });
        await page.goto("/ads");
        await expect(primary).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    });
  }
}

test("login returns to Ads and preserves the registration link", async ({ page }) => {
  await mockApi(page);
  await page.goto("/ads");
  await page.getByRole("link", { name: "Iniciar sesión", exact: true }).click();
  await expect(page.getByRole("link", { name: "Crea una" })).toHaveAttribute("href", "/register?next=/ads");
  await page.getByLabel("Usuario o correo").fill("negocio_qa");
  await page.getByLabel("Contraseña", { exact: true }).fill("qa-password-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === "/ads");
  await expect(page.getByRole("button", { name: "Continuar como @negocio_qa" })).toBeVisible();
});

test("registration returns to Ads and preserves the login link", async ({ page }) => {
  await mockApi(page);
  await page.goto("/ads");
  await page.locator("main").getByRole("link", { name: "Crear cuenta", exact: true }).click();
  await expect(page.getByRole("link", { name: "Entra", exact: true })).toHaveAttribute("href", "/login?next=/ads");
  await page.getByLabel(/^Usuario/).fill("negocio_qa");
  await page.getByLabel("Correo", { exact: true }).fill("qa@example.com");
  await page.getByLabel(/^Contraseña/).fill("qa-password-123");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === "/ads");
  await expect(page.getByRole("button", { name: "Continuar como @negocio_qa" })).toBeVisible();
});

test("external return destinations are ignored", async ({ page }) => {
  await mockApi(page);
  await page.goto("/login?next=https://example.com");
  await page.getByLabel("Usuario o correo").fill("negocio_qa");
  await page.getByLabel("Contraseña", { exact: true }).fill("qa-password-123");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
});

for (const mobile of [false, true]) {
  test(`Anunciar opens Ads from existing navigation (${mobile ? 'mobile' : 'desktop'})`, async ({ page }) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 });
    await mockApi(page);
    await page.goto('/login');
    const nav = mobile ? page.locator('nav').last() : page.locator('header');
    await nav.getByRole('link', { name: 'Anunciar', exact: true }).click();
    await expect(page).toHaveURL(url => url.pathname === "/ads");
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Anuncia tu negocio');
  });
}
