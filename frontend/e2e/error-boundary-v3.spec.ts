import { expect, test } from "@playwright/test";

for (const lang of ["es", "en"] as const) {
  test(`render error hides diagnostics and recovers in ${lang}`, async ({ page }) => {
    let malformed = true;
    const secret = "QA_PRIVATE_TRACE_MARKER";
    await page.addInitScript(language => localStorage.setItem("klk_lang", language), lang);
    await page.addInitScript(() => {
      const originalFetch = window.fetch;
      window.fetch = async (...args) => {
        const response = await originalFetch(...args);
        if (String(args[0]).includes("/api/v1/timelines/public?")) {
          const readJson = response.json.bind(response);
          response.json = async () => {
            const value = await readJson();
            if (value && !Array.isArray(value) && value.secret) {
              return { length: 1, map: () => { throw new Error(value.secret); } };
            }
            return value;
          };
        }
        return response;
      };
    });
    await page.route("**/api/v1/timelines/public?*", route => route.fulfill({
      headers: { "Access-Control-Allow-Origin": "http://localhost:3100", "Access-Control-Allow-Credentials": "true" },
      json: malformed ? { secret } : [],
    }));
    await page.goto("/");
    const alert = page.locator("main").getByRole("alert");
    await expect(alert.getByRole("heading", { name: lang === "es" ? "Algo salió mal" : "Something went wrong" })).toBeVisible();
    await expect(alert).toContainText(lang === "es" ? "No pudimos mostrar esta página." : "We couldn't show this page.");
    await expect(page.locator("body")).not.toContainText(secret);
    await expect(alert.getByRole("link", { name: lang === "es" ? "Volver al inicio" : "Back to home" })).toHaveAttribute("href", "/");
    malformed = false;
    await alert.getByRole("button", { name: lang === "es" ? "Reintentar" : "Retry" }).click();
    await expect(page.getByRole("heading", { name: lang === "es" ? "Inicio" : "Home", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: lang === "es" ? "Algo salió mal" : "Something went wrong" })).toHaveCount(0);
    await page.unrouteAll({ behavior: "wait" });
  });
}
