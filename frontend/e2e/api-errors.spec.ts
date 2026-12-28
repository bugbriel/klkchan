import { expect, test } from "@playwright/test";

for (const lang of ["es", "en"] as const) {
  test(`login hides server diagnostics in ${lang}`, async ({ page }) => {
    await page.addInitScript(language => localStorage.setItem("klk_lang", language), lang);
    await page.route("**/api/v1/auth/token", route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "Traceback SELECT password=secret /private" }) }));
    await page.goto("/login");
    await page.getByLabel(lang === "es" ? "Usuario o correo" : "Username or email").fill("qa_user");
    await page.getByLabel(lang === "es" ? "Contraseña" : "Password", { exact: true }).fill("qa-password");
    await page.locator("main").getByRole("button", { name: lang === "es" ? "Entrar" : "Log in" }).click();
    const alert = page.locator("main").getByRole("alert");
    await expect(alert).toHaveText(lang === "es" ? "No pudimos completar la acción. Inténtalo de nuevo." : "We couldn't complete the action. Try again.");
    await expect(alert).not.toContainText(/Traceback|SELECT|secret|private/);
  });
}
