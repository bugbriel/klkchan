import { expect, test, type Page } from "@playwright/test";

const cors = { "Access-Control-Allow-Origin": "http://localhost:3100", "Access-Control-Allow-Credentials": "true", "Access-Control-Allow-Headers": "content-type, x-klk-csrf, authorization" };
const offer = (page: Page, google: boolean, facebook: boolean) =>
  page.route("**/api/v1/auth/providers", route => route.fulfill({ headers: cors, json: { google, facebook } }));

test("without keys the log in and sign up screens are the usual ones", async ({ page }) => {
  for (const path of ["/login", "/register"]) {
    const answered = page.waitForResponse(r => r.url().includes("/auth/providers"));
    await page.goto(path);
    await answered;
    await expect(page.locator(".auth form")).toBeVisible();
    await expect(page.locator(".social-button")).toHaveCount(0);
    await expect(page.locator(".auth-divider")).toHaveCount(0);
  }
});

test("with keys both screens offer Google and Facebook and keep where the person was going", async ({ page }) => {
  await offer(page, true, true);
  await page.goto("/login?next=/post/1");
  await expect(page.getByRole("link", { name: "Continuar con Google" })).toHaveAttribute("href", /\/auth\/oauth\/google\/start\?next=%2Fpost%2F1$/);
  await expect(page.getByRole("link", { name: "Continuar con Facebook" })).toBeVisible();
  await page.goto("/register");
  await expect(page.getByRole("link", { name: "Continuar con Google" })).toHaveAttribute("href", /\/auth\/oauth\/google\/start$/);
});

test("coming back with an error explains it and never prints the address text", async ({ page }) => {
  await page.goto("/login?error=exists");
  await expect(page.locator(".auth").getByRole("alert")).toContainText("Ya hay una cuenta con ese correo");
  await page.goto("/login?error=%3Cscript%3Ealert(1)%3C%2Fscript%3E");
  await expect(page.locator(".auth form")).toBeVisible();
  await expect(page.locator(".auth").getByRole("alert")).toHaveCount(0);
});

test("the last step asks only for a username when Google already verified the email", async ({ page }) => {
  let sent: unknown;
  await page.route("**/api/v1/auth/oauth/pending", route => route.fulfill({ headers: cors, json: { provider: "google", email: "nueva@example.com", email_locked: true, next: "" } }));
  await page.route("**/api/v1/auth/oauth/complete", route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "POST" } });
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 409, headers: cors, json: { detail: "Usuario o correo ya registrado" } });
  });
  await page.goto("/register/complete");
  await expect(page.getByLabel("Correo")).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Correo")).toHaveValue("nueva@example.com");
  await page.getByLabel("Usuario").fill("nombre_nuevo");
  await page.getByRole("button", { name: "Crear cuenta" }).last().click();
  await expect(page.locator(".auth").getByRole("alert")).toHaveText("Usuario o correo ya registrado");
  expect(sent).toEqual({ username: "nombre_nuevo", email: "nueva@example.com" });
});

test("an expired last step sends the person back to start", async ({ page }) => {
  await page.goto("/register/complete");
  await expect(page.locator(".auth").getByRole("alert")).toContainText("caducó");
  await expect(page.getByRole("link", { name: "Volver a empezar" })).toBeVisible();
});

test("the screens fit a phone and a laptop", async ({ page }) => {
  await offer(page, true, true);
  for (const [width, height] of [[360, 740], [768, 1024], [1024, 768], [1366, 768]]) {
    await page.setViewportSize({ width, height });
    for (const path of ["/login", "/register"]) {
      await page.goto(path);
      await expect(page.getByRole("link", { name: "Continuar con Google" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} ${width}`).toBeTruthy();
    }
  }
});
