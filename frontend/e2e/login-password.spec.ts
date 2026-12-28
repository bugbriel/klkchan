import { expect, test, type Page } from "@playwright/test";

const syntheticPassword = "QA-test-password-1";
async function login(page: Page, username: string, reveal = false) {
  await page.goto("/login");
  await page.getByLabel("Usuario o correo").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(syntheticPassword);
  if (reveal) await page.getByRole("button", { name: "Mostrar contraseña", exact: true }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.locator("header").getByRole("button", { name: `Menú de perfil de ${username}` })).toBeVisible();
}

test("login toggle preserves value and caret without submitting or making requests", async ({ page }) => {
  await page.goto("/login");
  const input = page.getByLabel("Contraseña", { exact: true });
  const value = "Una clave sintética larga á!@#$%1234567890";
  await expect(input).toHaveAttribute("type", "password");
  await expect(input).toHaveAttribute("autocomplete", "current-password");
  await page.getByLabel("Usuario o correo").fill("usuario_prueba");
  await input.fill(value);
  await input.evaluate(el => el.closest("form")!.addEventListener("submit", event => { event.preventDefault(); document.body.dataset.submitted = "yes"; }));
  await input.focus();
  await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(3, 7));
  const beforeIcon = await page.getByRole("button", { name: "Mostrar contraseña" }).locator("path").getAttribute("d");
  await page.waitForLoadState("networkidle"); // deja terminar las precargas de la página
  let requests = 0;
  page.on("request", () => { requests++; });
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(input).toHaveAttribute("type", "text");
  await expect(input).toHaveValue(value);
  await expect(input).toBeFocused();
  expect(await input.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([3, 7]);
  const hiddenIcon = await page.getByRole("button", { name: "Ocultar contraseña" }).locator("path").getAttribute("d");
  expect(hiddenIcon).not.toEqual(beforeIcon);
  await expect(page.getByRole("button", { name: "Ocultar contraseña" }).locator("svg")).toHaveAttribute("aria-hidden", "true");
  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
  await expect(input).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(input).toHaveValue(value);
  expect(requests).toBe(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-submitted", "yes");
  await page.reload();
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveAttribute("type", "password");
});

test("toggle is keyboard accessible with tab, Enter and Space", async ({ page }) => {
  await page.goto("/login");
  const input = page.getByLabel("Contraseña", { exact: true });
  await input.focus();
  await page.keyboard.press("Tab");
  const button = page.getByRole("button", { name: "Mostrar contraseña" });
  await expect(button).toBeFocused();
  expect(await button.evaluate(el => getComputedStyle(el).outlineStyle)).not.toBe("none");
  await page.keyboard.press("Enter");
  await expect(input).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Ocultar contraseña" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(input).toHaveAttribute("type", "password");
});

test("failed login hides password and preserves required validation", async ({ page }) => {
  await page.goto("/login");
  const form = page.locator("main form");
  expect(await form.evaluate((el: HTMLFormElement) => el.checkValidity())).toBe(false);
  let attempts = 0;
  page.on("request", req => { if (req.url().endsWith("/auth/token")) attempts++; });
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  expect(attempts).toBe(0);
  await page.getByLabel("Usuario o correo").fill("advertiser_qa");
  await page.getByLabel("Contraseña", { exact: true }).fill("clave-incorrecta-123");
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveAttribute("type", "password");
});

for (const reveal of [false, true]) {
  test(`real login works with password ${reveal ? "visible" : "hidden"}`, async ({ page }) => {
    await login(page, "viewer_qa", reveal);
  });
}

test("registration password keeps validation and visibility control", async ({ page }) => {
  await page.goto("/register");
  const input = page.getByLabel("Contraseña", { exact: true });
  await expect(input).toHaveAttribute("type", "password");
  await expect(input).toHaveAttribute("autocomplete", "new-password");
  await expect(input).toHaveAttribute("minlength", "8");
  await input.fill("clave-sintetica-42");
  await page.getByRole("button", { name: "Mostrar contraseña", exact: true }).click();
  await expect(input).toHaveAttribute("type", "text");
  await expect(input).toHaveValue("clave-sintetica-42");
});

test("real registration succeeds with a visible password", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel(/^Usuario/).fill("password_qa_user");
  await page.getByLabel("Correo", { exact: true }).fill("password-qa@example.com");
  await page.getByLabel("Contraseña", { exact: true }).fill("Registro-sintetico-42");
  await page.getByRole("button", { name: "Mostrar contraseña", exact: true }).click();
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(page.locator("header").getByRole("button", { name: "Menú de perfil de password_qa_user" })).toBeVisible();
});

test("change password fields are independent and hide on submit", async ({ page }) => {
  await login(page, "viewer_qa");
  await page.goto("/change-password");
  await expect(page.locator("header").getByRole("button", { name: "Menú de perfil de viewer_qa" })).toBeVisible();
  const old = page.getByLabel("Contraseña actual", { exact: true });
  const next = page.getByLabel("Nueva contraseña", { exact: true });
  const confirm = page.getByLabel("Confirmar contraseña", { exact: true });
  await old.fill(syntheticPassword); await next.fill("Nueva-sintetica-123"); await confirm.fill("Distinta-sintetica-123");
  await page.getByRole("button", { name: "Mostrar contraseña actual" }).click();
  await page.getByRole("button", { name: "Mostrar nueva contraseña" }).click();
  await expect(old).toHaveAttribute("type", "text"); await expect(next).toHaveAttribute("type", "text");
  await expect(confirm).toHaveAttribute("type", "password");
  await expect(old).toHaveAttribute("autocomplete", "current-password");
  await expect(next).toHaveAttribute("autocomplete", "new-password");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("no coinciden");
  await expect(old).toHaveAttribute("type", "password"); await expect(next).toHaveAttribute("type", "password");
});

test("reset password fields toggle independently and retain validation", async ({ page }) => {
  await page.goto("/reset-password#token=synthetic-token");
  const next = page.getByLabel("Nueva contraseña", { exact: true });
  const confirm = page.getByLabel("Confirmar contraseña", { exact: true });
  await next.fill("Nueva-sintetica-123"); await confirm.fill("Distinta-sintetica-123");
  await page.getByRole("button", { name: "Mostrar nueva contraseña" }).click();
  await expect(next).toHaveAttribute("type", "text"); await expect(confirm).toHaveAttribute("type", "password");
  await expect(confirm).toHaveAttribute("autocomplete", "new-password");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("no coinciden");
  await expect(next).toHaveAttribute("type", "password");
});

test("password control fits five viewports", async ({ page }, testInfo) => {
  await page.goto("/login");
  await page.getByLabel("Usuario o correo").fill("usuario_prueba");
  const input = page.getByLabel("Contraseña", { exact: true });
  await input.fill("Clave-sintetica-42");
  for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const button = page.getByRole("button", { name: "Mostrar contraseña" });
    const inputBox = (await input.boundingBox())!, buttonBox = (await button.boundingBox())!;
    expect(buttonBox.width).toBeGreaterThanOrEqual(44);
    expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(inputBox.x + inputBox.width + 1);
    expect(await input.evaluate(el => parseFloat(getComputedStyle(el).paddingRight))).toBeGreaterThanOrEqual(buttonBox.width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath(`password-after-${width}.png`), fullPage: true });
  }
});
