import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

const documents = [["Reglas de KLKCHAN", "/rules"], ["Política de privacidad", "/privacy"], ["Acuerdo del usuario", "/terms"]] as const;
for (const mobile of [false, true]) for (const authenticated of [false, true]) for (const theme of ["light", "dark"]) {
  test(`${mobile ? "móvil" : "escritorio"}, ${authenticated ? "sesión" : "anónimo"}, ${theme}`, async ({ page }) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.addInitScript(({ authenticated, theme }) => { localStorage.setItem("klk_theme", theme); if (authenticated) localStorage.setItem("klk_token", "test-token"); }, { authenticated, theme });
    await page.route("**/api/v1/**", route => {
      const url = route.request().url();
      if (url.includes("/users/me")) return route.fulfill({ json: { id: 1, username: "prueba", karma: 0, post_count: 0, comment_count: 0, level: "nuevo", badges: [], created_at: "2026-01-01" } });
      return route.fulfill({ json: [] });
    });
    await page.goto("/rules");
    if (authenticated) await expect(page.getByRole("link", { name: "Publicar" })).toBeVisible();
    else await expect(page.getByRole("link", { name: "Entrar" })).toBeVisible();
    const section = page.getByRole("region", { name: "Acerca de KLKCHAN" }).filter({ visible: true });
    for (const [title, path] of documents) {
      const link = section.getByRole("link", { name: title });
      await expect(link).toBeVisible();
      await page.locator("body").click({ position: { x: 1, y: 1 } });
      for (let i = 0; i < 40 && !await link.evaluate(el => el === document.activeElement); i++) await page.keyboard.press("Tab");
      await expect(link).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText("Borrador pendiente de aprobación.")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Índice de contenido" })).toBeVisible();
      const samples = await page.locator(".policy-page").evaluate(root => {
        const luminance = (color: string) => {
          const rgb = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
          return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
        };
        return [".policy-eyebrow", "h1", ".policy-meta", ".policy-draft", ".policy-index h2", ".policy-index a", ".policy-section h2", ".policy-section p"].map(selector => {
          const element = root.querySelector(selector)!;
          let background: Element | null = element;
          while (background && getComputedStyle(background).backgroundColor === "rgba(0, 0, 0, 0)") background = background.parentElement;
          const a = luminance(getComputedStyle(element).color), b = luminance(getComputedStyle(background!).backgroundColor);
          return { selector, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
        });
      });
      for (const sample of samples) expect(sample.ratio, `${theme}: ${sample.selector}`).toBeGreaterThanOrEqual(4.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await page.reload();
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    }
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const nav = page.getByRole("navigation", { name: mobile ? "Navegación móvil" : "Navegación principal" });
    for (const name of ["Inicio", "Explorar", "Comunidades", "Anunciar"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    if (authenticated && !mobile) await expect(page.getByRole("heading", { name: "Mis comunidades" })).toBeVisible();
    if (!authenticated && theme === "light") {
      await mkdir("qa-artifacts/policies", { recursive: true });
      await page.screenshot({ path: `qa-artifacts/policies/${mobile ? "mobile" : "desktop"}.png`, fullPage: true });
    }
  });
}
