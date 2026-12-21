import { test, expect } from "@playwright/test";

const docs = [["/rules", "Reglas de KLKCHAN"], ["/privacy", "Política de privacidad"], ["/terms", "Acuerdo del usuario"]] as const;
for (const signedIn of [false, true]) test(`backend QA real: ${signedIn ? "sesión" : "anónimo"}`, async ({ page, request }) => {
  if (signedIn) {
    const login = await request.post("http://localhost:8100/api/v1/auth/token", { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
    expect(login.status()).toBe(200);
    const { access_token } = await login.json();
    expect(access_token).toBeTruthy();
    await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
  }
  for (const [path, title] of docs) {
    const me = signedIn ? page.waitForResponse(r => r.url().endsWith("/users/me") && r.status() === 200) : null;
    await page.goto(path);
    if (me) await me;
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: signedIn ? "Publicar" : "Entrar", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
