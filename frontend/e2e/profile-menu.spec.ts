import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, username = "advertiser_qa") {
  await page.goto("/login");
  await page.getByLabel("Usuario o correo").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill("QA-test-password-1");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("button", { name: `Menú de perfil de ${username}` })).toBeVisible();
}

test("guest keeps login actions and no private profile menu", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator("header").getByRole("link", { name: "Entrar", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Menú de perfil de/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("guest.png") });
});

test("account avatar uses the image from the real profile and falls back on failure", async ({ page, request }) => {
  const origin = "http://127.0.0.1:8100/api/v1";
  const signed = await request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" } });
  expect(signed.status()).toBe(200);
  const token = (await signed.json()).access_token as string;
  const headers = { Authorization: `Bearer ${token}` };
  try {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpiIQAAAABJRU5ErkJggg==", "base64");
    const uploaded = await request.post(`${origin}/uploads`, { headers, multipart: { file: { name: "foto.png", mimeType: "image/png", buffer: png } } });
    const { url } = await uploaded.json() as { url: string };
    expect((await request.patch(`${origin}/users/me`, { headers, data: { avatar_url: url } })).status()).toBe(200);
    await page.addInitScript(value => localStorage.setItem("klk_token", value), token);
    await page.goto("/");
    const trigger = page.getByRole("button", { name: "Menú de perfil de viewer_qa" });
    await expect(trigger.locator("img")).toBeVisible();
    await expect.poll(() => trigger.locator("img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    await trigger.click();
    await expect(page.locator("#profile-panel img")).toHaveCount(1);
    await page.route("**/media/**", route => route.abort());
    await page.reload();
    await expect(trigger).toContainText("V");
    await expect(trigger.locator("img")).toHaveCount(0);
  } finally {
    await request.patch(`${origin}/users/me`, { headers, data: { avatar_url: null } });
  }
});

test("menu reflects real account and coordinates with notifications", async ({ page }, info) => {
  await login(page);
  const trigger = page.getByRole("button", { name: "Menú de perfil de advertiser_qa" });
  const user = await page.evaluate(async () => {
    const token = localStorage.getItem("klk_token");
    return (await fetch("http://localhost:8100/api/v1/users/me", { headers: { Authorization: `Bearer ${token}` } })).json();
  });
  let accountRequests = 0;
  page.on("request", req => { if (req.url().includes("/users/me")) accountRequests++; });
  await trigger.click();
  const panel = page.locator("#profile-panel");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toContainText("@advertiser_qa");
  await expect(panel).toContainText(`${user.karma} ${user.karma === 1 ? "punto" : "puntos"}`);
  await expect(panel).toContainText(user.level);
  await expect(panel.locator("dl")).toContainText(String(user.post_count));
  await expect(panel.locator("dl")).toContainText(String(user.comment_count));
  await expect(panel.locator("dl")).toContainText(String(user.badges.length));
  await expect(panel).not.toContainText(user.email);
  await expect(panel.getByRole("link", { name: "Revisar campañas" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("profile-open.png") });
  await page.getByRole("button", { name: /Notificaciones, .* sin leer/ }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("#notification-panel")).toBeVisible();
  await trigger.click();
  await expect(page.locator("#notification-panel")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click(); await trigger.click();
  await expect(panel).toHaveCount(0);
  await trigger.click(); await page.locator("main").click({ position: { x: 1, y: 1 } });
  await expect(panel).toHaveCount(0);
  expect(accountRequests).toBe(0);
});

test("profile links navigate to real sections and logout uses existing action", async ({ page }) => {
  await login(page);
  const trigger = page.getByRole("button", { name: "Menú de perfil de advertiser_qa" });
  await trigger.click();
  await page.getByRole("link", { name: "Mis publicaciones" }).click();
  await expect(page).toHaveURL(/\/u\/advertiser_qa#publicaciones$/);
  await expect(page.locator("#publicaciones")).toBeVisible();
  await expect(page.locator("#profile-panel")).toHaveCount(0);
  await trigger.click();
  await page.getByRole("link", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/change-password$/);
  await trigger.click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: /Menú de perfil de/ })).toHaveCount(0);
});

test("panel remains usable at requested widths and honors reduced motion", async ({ page }, info) => {
  await login(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Menú de perfil de advertiser_qa" }).click();
  for (const [width, height] of [[360,800], [390,844], [768,1024], [1366,768], [1920,1080]]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator("#profile-panel")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`profile-${width}.png`) });
  }
  expect(await page.locator("#profile-panel").evaluate(el => getComputedStyle(el).animationName)).toBe("none");
  await page.getByRole("button", { name: "Cerrar menú de perfil" }).click();
  await expect(page.getByRole("button", { name: "Menú de perfil de advertiser_qa" })).toBeFocused();
});
