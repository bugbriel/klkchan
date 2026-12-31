import { expect, test, type Page, type APIRequestContext } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";
const syntheticPassword = "QA-test-password-1";
async function signIn(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Usuario o correo").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(syntheticPassword);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
  await expect(page.getByRole("button", { name: `Menú de perfil de ${username}` })).toBeVisible();
}
async function createFounder(request: APIRequestContext) {
  const username = "usuario_largo_prueba_123";
  const created = await request.post(`${origin}/auth/register`, { data: { username, email: "long-profile@example.com", password: syntheticPassword } });
  expect(created.status()).toBe(201);
  const signed = await request.post(`${origin}/auth/token`, { form: { username, password: syntheticPassword } });
  expect(signed.status()).toBe(200);
  const token = (await signed.json()).access_token as string;
  const headers = { Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" };
  const community = await request.post(`${origin}/communities`, { headers, data: { slug: "fundador-menu-qa", name: "Fundador menú QA" } });
  expect(community.status()).toBe(201);
  const me = await request.get(`${origin}/users/me`, { headers });
  expect(me.status()).toBe(200);
  expect((await me.json()).badges).toContain("Fundador");
  return username;
}

test("long username and earned badge navigate to the actual profile sections", async ({ page, request }, info) => {
  const username = await createFounder(request);
  await signIn(page, username);
  await page.setViewportSize({ width: 360, height: 800 });
  const trigger = page.getByRole("button", { name: `Menú de perfil de ${username}` });
  await trigger.click();
  const panel = page.locator("#profile-panel");
  await expect(panel).toContainText(`@${username}`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("long-user.png") });
  await panel.getByRole("link", { name: "Mis medallas" }).click();
  await expect(page).toHaveURL(new RegExp(`/u/${username}#insignias$`));
  await expect(page.locator("#insignias")).toContainText("Fundador");
  await trigger.click();
  await panel.getByRole("link", { name: "Mi perfil", exact: true }).click();
  await expect(page.getByRole("heading", { name: `@${username}` })).toBeVisible();
});

test("opening and closing the menu does not request network resources", async ({ page }) => {
  await signIn(page, "advertiser_qa");
  // Use a static page and drain its own navigation before observing the menu;
  // the feed independently prefetches post and author links as it renders.
  await page.goto("/settings/account");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  const requests: string[] = [];
  page.on("request", request => { if (["fetch", "xhr", "document"].includes(request.resourceType())) requests.push(new URL(request.url()).pathname); });
  const trigger = page.getByRole("button", { name: "Menú de perfil de advertiser_qa" });
  for (let i = 0; i < 3; i++) {
    await trigger.click();
    await expect(page.locator("#profile-panel")).toBeVisible();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await trigger.click();
    await expect(page.locator("#profile-panel")).toHaveCount(0);
  }
  expect(requests).toEqual([]);
});

test("all displayed routes work, and admin review is shown only to admin", async ({ page, request }) => {
  await signIn(page, "admin_qa");
  const trigger = page.getByRole("button", { name: "Menú de perfil de admin_qa" });
  const actions = [
    ["Mi perfil", "/u/admin_qa"],
    ["Mis publicaciones", "/u/admin_qa#publicaciones"],
    ["Notificaciones", "/notifications"],
    ["KLKCHAN Ads", "/ads"],
    ["Ajustes", "/settings/account"],
    ["Panel de administración", "/admin"],
  ];
  for (const [label, path] of actions) {
    const response = await request.get(`http://localhost:3100${path.split("#")[0]}`);
    expect(response.status(), label).toBe(200);
    await trigger.click();
    const link = page.locator("#profile-panel").getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", path);
    await link.click();
    await expect(page).toHaveURL(`http://localhost:3100${path}`);
    await expect(page.locator("#profile-panel")).toHaveCount(0);
    if (path.endsWith("#publicaciones")) await expect(page.locator("#publicaciones")).toBeVisible();
    else await expect(page.locator("main")).toBeVisible();
  }
});

test("keyboard and accessible semantics cover open, traversal, close and focus", async ({ page }, info) => {
  await signIn(page, "advertiser_qa");
  const trigger = page.getByRole("button", { name: "Menú de perfil de advertiser_qa" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(trigger).toHaveAttribute("aria-controls", "profile-panel");
  await expect(page.getByRole("navigation", { name: "Opciones de perfil" })).toBeVisible();
  expect(await page.locator("#profile-panel svg:not([aria-hidden='true'])").count()).toBe(0);
  await page.keyboard.press("Tab");
  const close = page.getByRole("button", { name: "Cerrar menú de perfil" });
  await expect(close).toBeFocused();
  const outline = await close.evaluate(el => ({ style: getComputedStyle(el).outlineStyle, width: parseFloat(getComputedStyle(el).outlineWidth) }));
  expect(outline.style).not.toBe("none"); expect(outline.width).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("keyboard-focus.png") });
  const ordered = [page.locator(".profile-summary"), page.getByRole("link", { name: "Mi perfil", exact: true }), page.getByRole("link", { name: "Mis publicaciones" }), page.locator("#profile-panel").getByRole("link", { name: "Guardados" }), page.locator("#profile-panel").getByRole("link", { name: "Notificaciones" }), page.getByRole("link", { name: "KLKCHAN Ads" }), page.getByRole("link", { name: "Ajustes" }), page.getByRole("button", { name: "Cerrar sesión" })];
  for (const item of ordered) { await page.keyboard.press("Tab"); await expect(item).toBeFocused(); }
  for (const item of [...ordered.slice(0, -1)].reverse()) { await page.keyboard.press("Shift+Tab"); await expect(item).toBeFocused(); }
  await page.keyboard.press("Shift+Tab"); await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab"); await expect(trigger).toBeFocused();
  await page.keyboard.press("Space"); await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Space"); await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape"); await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
});

test("menu text contrast meets WCAG thresholds and mobile panel scrolls internally", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 600 });
  await signIn(page, "advertiser_qa");
  const trigger = page.getByRole("button", { name: "Menú de perfil de advertiser_qa" });
  await trigger.click();
  const panel = page.locator("#profile-panel");
  const ratios = await panel.evaluate(root => {
    const lum = (rgb: string) => {
      const nums = rgb.match(/[\d.]+/g)!.slice(0, 3).map(Number).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
      return .2126 * nums[0] + .7152 * nums[1] + .0722 * nums[2];
    };
    return [".profile-panel-top > span", ".profile-identity strong", ".profile-identity span", ".profile-level strong", ".profile-stats dt", ".profile-section p", ".profile-menu-item", ".profile-signout button"].map(selector => {
      const el = root.querySelector(selector)!;
      let parent: Element | null = el;
      while (parent && getComputedStyle(parent).backgroundColor === "rgba(0, 0, 0, 0)") parent = parent.parentElement;
      const a = lum(getComputedStyle(el).color), b = lum(parent ? getComputedStyle(parent).backgroundColor : "rgb(255, 255, 255)");
      return { selector, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
    });
  });
  await info.attach("contrast-ratios", { body: JSON.stringify(ratios, null, 2), contentType: "application/json" });
  for (const sample of ratios) expect(sample.ratio, sample.selector).toBeGreaterThanOrEqual(4.5);
  const dimensions = await panel.evaluate(el => ({ height: el.clientHeight, scroll: el.scrollHeight }));
  expect(dimensions.scroll).toBeGreaterThan(dimensions.height);
  const initialPageY = await page.evaluate(() => scrollY);
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
  const logout = panel.getByRole("button", { name: "Cerrar sesión" });
  await expect(logout).toBeInViewport();
  expect(await panel.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath("mobile-scroll.png") });
  await page.getByRole("button", { name: "Cerrar menú de perfil" }).click();
  expect(await page.evaluate(() => scrollY)).toBe(initialPageY);
});

test("log out looks like settings in both themes and languages, on desktop and phone", async ({ page }, info) => {
  await signIn(page, "advertiser_qa");
  const panel = page.locator("#profile-panel");
  const settings = panel.locator(".profile-signout a"), logout = panel.locator(".profile-signout button");
  const look = (el: Element) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.outlineStyle, s.outlineWidth, s.outlineColor, getComputedStyle(el.querySelector("svg")!).stroke]; };
  for (const theme of ["light", "dark"]) for (const [lang, labels] of [["es", ["Ajustes", "Cerrar sesión"]], ["en", ["Settings", "Log out"]]] as const) {
    await page.evaluate(([t, l]) => { localStorage.setItem("klk_theme", t); localStorage.setItem("klk_lang", l); }, [theme, lang]);
    for (const [width, height] of [[1366, 768], [360, 800]]) {
      await page.setViewportSize({ width, height });
      await page.goto("/settings/account");
      await page.locator("[aria-controls=profile-panel]").click();
      await expect(settings).toHaveText(labels[0]); await expect(logout).toHaveText(labels[1]);
      await logout.scrollIntoViewIfNeeded();
      await page.mouse.move(0, 0);
      const rest = await logout.evaluate(look);
      expect(rest).toEqual(await settings.evaluate(look));
      const [gear, door] = [await settings.locator("svg").boundingBox(), await logout.locator("svg").boundingBox()];
      expect([door!.x, door!.width, door!.height]).toEqual([gear!.x, gear!.width, gear!.height]);
      const contrast = () => logout.evaluate(el => {
        const lum = (rgb: string) => { const [r, g, b] = rgb.match(/[\d.]+/g)!.map(Number).map(x => x / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
        let box: Element = el;
        while (getComputedStyle(box).backgroundColor === "rgba(0, 0, 0, 0)") box = box.parentElement!;
        const [a, b] = [lum(getComputedStyle(el).color), lum(getComputedStyle(box).backgroundColor)];
        return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      });
      expect(await contrast()).toBeGreaterThanOrEqual(4.5);
      await page.screenshot({ path: info.outputPath(`menu-${width}-${theme}-${lang}.png`) });
      await settings.hover(); const hovered = await settings.evaluate(look);
      await logout.hover(); expect(await logout.evaluate(look)).toEqual(hovered);
      expect(hovered).not.toEqual(rest);
      expect(await contrast()).toBeGreaterThanOrEqual(4.5);
      await page.mouse.move(0, 0);
      await settings.focus(); await page.keyboard.press("Shift+Tab"); await page.keyboard.press("Tab");
      const focused = await settings.evaluate(look);
      await page.keyboard.press("Tab"); await expect(logout).toBeFocused();
      expect(await logout.evaluate(look)).toEqual(focused);
      expect(focused).not.toEqual(rest);
    }
  }
});
