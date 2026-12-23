import { test, expect } from "@playwright/test";
import type { Post } from "../src/lib/api";
import { mkdir } from "node:fs/promises";

const api = "http://localhost:8000/api/v1";
const fixture: Post = { id: 9876, community: "noticias", title: "Publicación de prueba de interfaz", body: "Contenido de prueba", kind: "text", url: null, image_url: null, author: { username: "Anon-prueba", anonymous: true }, score: 12, comment_count: 3, my_vote: 0, tags: ["prueba"], created_at: new Date().toISOString() };

for (const mobile of [false, true]) {
  test(`API REAL: inicio, comentarios y búsqueda ${mobile ? "móvil" : "escritorio"}`, async ({ page, request }) => {
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    const response = await request.get(`${api}/timelines/public?sort=new&limit=15&offset=0`);
    expect(response.ok()).toBeTruthy();
    const posts: Post[] = await response.json();
    expect(posts.length, "La API local debe tener publicaciones para esta prueba real").toBeGreaterThan(0);
    await page.goto("/");
    const first = page.locator("main article").first();
    await expect(first.getByRole("heading")).toHaveText(posts[0].title.trim());
    const comments = first.getByRole("link", { name: /comentarios/ });
    await expect(comments).toBeInViewport();
    await expect(first.getByRole("heading")).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole("link", { name: "Anunciar", exact: true }).filter({ visible: true })).toHaveCount(1);
    await mkdir("qa-artifacts", { recursive: true });
    await page.screenshot({ path: `qa-artifacts/home-real-${mobile ? "mobile" : "desktop"}.png`, fullPage: true });
    await comments.click();
    await expect(page).toHaveURL(`/post/${posts[0].id}`);
    await expect(page.locator("main article").getByRole("heading")).toHaveText(posts[0].title.trim());
    const query = posts[0].title.trim().split(/\s+/)[0];
    await page.getByRole("searchbox").fill(query);
    const result = page.waitForResponse(r => r.url().includes("/search/posts?") && r.status() === 200);
    await page.getByRole("searchbox").press("Enter");
    const found: Post[] = await (await result).json();
    expect(found.some(p => p.id === posts[0].id)).toBe(true);
    await page.getByRole("heading", { name: posts[0].title.trim(), exact: true }).getByRole("link").click();
    await expect(page).toHaveURL(`/post/${posts[0].id}`);
  });
}

test("API REAL: preflight CORS permite 3000 y rechaza 3001", async ({ request }) => {
  for (const port of [3000, 3001]) {
    const response = await request.fetch(`${api}/timelines/public`, { method: "OPTIONS", headers: { Origin: `http://localhost:${port}`, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "x-klk-csrf" } });
    expect(response.status()).toBe(port === 3000 ? 200 : 400);
    expect(response.headers()["access-control-allow-origin"]).toBe(port === 3000 ? "http://localhost:3000" : undefined);
  }
});

test("SIMULADA: filtros, respuestas fuera de orden y reintento conservan selección", async ({ page }) => {
  let fail = false;
  let release: (() => void) | undefined;
  await page.route("**/timelines/public?**", async route => {
    const sort = new URL(route.request().url()).searchParams.get("sort");
    if (sort === "hot") await new Promise<void>(resolve => { release = resolve; });
    if (fail) return route.abort("failed");
    await route.fulfill({ json: [{ ...fixture, title: `Orden ${sort}` }] });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Orden new" })).toBeVisible();
  const hotRequest = page.waitForRequest("**/timelines/public?sort=hot&**");
  await page.getByRole("button", { name: "En tendencia", exact: true }).click();
  await hotRequest;
  await page.getByRole("button", { name: "Más votados" }).click();
  await expect(page.getByRole("heading", { name: "Orden top" })).toBeVisible();
  release?.();
  await expect(page.getByRole("button", { name: "Más votados" })).toHaveAttribute("aria-pressed", "true");
  fail = true;
  await page.getByRole("button", { name: "Recientes" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(/No pudimos cargar las publicaciones/);
  fail = false;
  const retry = page.waitForRequest("**/timelines/public?sort=new&**");
  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await retry;
  await expect(page.getByRole("heading", { name: "Orden new" })).toBeVisible();
});

test("SIMULADA: vacío, búsqueda vacía y error de búsqueda", async ({ page }) => {
  await page.route("**/timelines/public?**", route => route.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("Aquí todavía no");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("al menos 2 caracteres");
  await page.route("**/search/posts?**", route => route.fulfill({ json: [] }));
  await page.getByRole("searchbox").fill("sin resultados");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.getByRole("status")).toContainText("No encontramos publicaciones");
  await page.route("**/search/posts?**", route => route.abort("failed"));
  await page.getByRole("searchbox").fill("fallo");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.locator("main").getByRole("alert")).toContainText("No pudimos cargar");
});

test("SIMULADA: texto largo, imagen, anonimato, teclado y compartir sin APIs nativas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined });
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.route("**/timelines/public?**", route => route.fulfill({ json: [{ ...fixture, title: "Título".repeat(35), body: "Contenido".repeat(100), image_url: "/ads/coffee-example.svg" }] }));
  await page.goto("/");
  await expect(page.getByText("Anon-prueba · Anónimo")).toBeVisible();
  await expect(page.getByRole("link", { name: /Anon-prueba/ })).toHaveCount(0);
  const card = page.locator("main article");
  await expect(card.locator("img")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Compartir" }).click();
  await expect(page.getByLabel("Enlace de la publicación")).toHaveValue("http://localhost:3000/post/9876");
  await page.getByRole("button", { name: "Más votados" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Más votados" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.getByRole("button", { name: "Más votados" }).evaluate(el => getComputedStyle(el).outlineStyle)).toBe("solid");
  // Entre los filtros y la tarjeta están los botones de vista y de voto.
  const community = card.getByRole("link", { name: "c/noticias" });
  for (let i = 0; i < 6 && !await community.evaluate(el => el === document.activeElement); i++) await page.keyboard.press("Tab");
  await expect(community).toBeFocused();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  const actions = await card.getByRole("button", { name: "Compartir" }).boundingBox();
  const nav = await page.getByRole("navigation", { name: "Navegación móvil" }).boundingBox();
  expect(actions!.y + actions!.height).toBeLessThan(nav!.y);
});

test("SIMULADA: sesión, voto, comunidades seguidas, paginación y acceso a notificaciones", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("klk_token", "ui-test-token"));
  const user = { id: 42, username: "cuenta_de_prueba", karma: 0, post_count: 0, comment_count: 0, level: "Novato", badges: [], created_at: new Date().toISOString() };
  await page.route("**/api/v1/**", route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/users/me")) return route.fulfill({ json: user });
    if (url.pathname.endsWith("/unread-count")) return route.fulfill({ json: { count: 2 } });
    if (url.pathname.endsWith("/vote")) {
      expect(route.request().method()).toBe("PUT");
      expect(route.request().postDataJSON()).toEqual({ value: 1 });
      expect(route.request().headers().authorization).toBe("Bearer ui-test-token");
      return route.fulfill({ json: { score: 13, my_vote: 1 } });
    }
    if (url.pathname.endsWith("/timelines/home")) return route.fulfill({ json: [{ ...fixture, id: 9999, title: "Mi comunidad seguida" }] });
    if (url.pathname.endsWith("/timelines/public")) return route.fulfill({ json: url.searchParams.get("offset") === "0" ? Array.from({ length: 15 }, (_, i) => ({ ...fixture, id: fixture.id + i })) : [{ ...fixture, id: 9998, title: "Siguiente página" }] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/");
  const first = page.locator("main article").first();
  await first.getByRole("button", { name: "Voto positivo" }).click();
  await expect(first.getByRole("button", { name: "Voto positivo" })).toHaveAttribute("aria-pressed", "true");
  await expect(first).toContainText("13");
  const bell = page.getByRole("button", { name: "Notificaciones, 2 sin leer" });
  await expect(bell).toContainText("2");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Ver más", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Siguiente página" })).toBeVisible();
  await expect(page.locator("main article")).toHaveCount(16);
  const home = page.waitForRequest("**/timelines/home?sort=hot&**");
  await page.getByRole("button", { name: "Mis comunidades" }).click();
  await home;
  await expect(page.getByRole("heading", { name: "Mi comunidad seguida" })).toBeVisible();
  await expect(page.getByRole("button", { name: "En tendencia", exact: true })).toHaveAttribute("aria-pressed", "true");
  await bell.click();
  await page.getByRole("link", { name: "Ver todas las notificaciones" }).click();
  await expect(page).toHaveURL("/notifications");
});
