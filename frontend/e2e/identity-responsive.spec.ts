import { expect, test } from "@playwright/test";

for (const width of [360, 768, 1440]) for (const lang of ["es", "en"]) for (const theme of ["light", "dark"]) {
  test(`404 and login fit at ${width}px in ${lang}, ${theme}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(({ language, color }) => { localStorage.setItem("klk_lang", language); localStorage.setItem("klk_theme", color); }, { language: lang, color: theme });
    await page.goto("/pagina-qa-inexistente");
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const main = page.locator("main");
    await expect(main.getByRole("heading", { name: lang === "es" ? "Esa página no existe" : "That page doesn't exist" })).toBeVisible();
    await expect(main.getByRole("link", { name: lang === "es" ? "Explorar comunidades" : "Explore communities" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const ratio = await main.locator(".panel p").evaluate(element => {
      const lum = (rgb: string) => {
        const values = rgb.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
        return .2126 * values[0] + .7152 * values[1] + .0722 * values[2];
      };
      let parent: Element | null = element;
      while (parent && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") parent = parent.parentElement;
      const fg = lum(getComputedStyle(element).color), bg = lum(parent ? getComputedStyle(parent).backgroundColor : "rgb(255,255,255)");
      return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
    });
    await info.attach("404-contrast", { body: JSON.stringify({ width, lang, theme, ratio }), contentType: "application/json" });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await page.screenshot({ path: info.outputPath("404.png"), fullPage: true });
    await page.goto("/login");
    await expect(page.getByLabel(lang === "es" ? "Usuario o correo" : "Username or email")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
