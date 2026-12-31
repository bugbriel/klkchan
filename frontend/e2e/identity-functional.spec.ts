import { expect, test } from "@playwright/test";

const api = "http://127.0.0.1:8100/api/v1";
const cors = { "Access-Control-Allow-Origin": "http://localhost:3100", "Access-Control-Allow-Credentials": "true" };
const fixture = (id: number) => ({ id, community: "noticias", title: `Publicación QA ${id}`, body: "Contenido sintético", kind: "text", url: null, image_url: null, author: { username: "autor_qa", anonymous: false }, score: 0, comment_count: 0, my_vote: 0, tags: [], created_at: "2026-01-01T00:00:00Z" });

async function tokenFor(page: import("@playwright/test").Page, username = "viewer_qa") {
  const login = await page.request.post(`${api}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  expect(login.ok()).toBeTruthy();
  return (await login.json()).access_token as string;
}

test("offline notice preserves input and reconnect retries the feed", async ({ page, context }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox").first();
  await search.fill("borrador sin perder ñ");
  await context.setOffline(true);
  await expect(page.getByText("No tienes conexión. Revisa tu internet e inténtalo de nuevo.")).toHaveCount(1);
  await expect(search).toHaveValue("borrador sin perder ñ");
  const retry = page.waitForResponse(response => response.url().includes("/api/v1/timelines/public?") && response.status() === 200);
  await context.setOffline(false);
  await retry;
  await expect(page.getByText("No tienes conexión. Revisa tu internet e inténtalo de nuevo.")).toHaveCount(0);
  await expect(search).toHaveValue("borrador sin perder ñ");
});

test("offline retry reissues an interrupted read without clearing the draft", async ({ page, context }) => {
  let calls = 0;
  await page.addInitScript(() => {
    const originalFetch = window.fetch;
    (window as typeof window & { qaFeedAttempts: number }).qaFeedAttempts = 0;
    window.fetch = (...args) => {
      if (String(args[0]).includes("/api/v1/timelines/public?")) (window as typeof window & { qaFeedAttempts: number }).qaFeedAttempts++;
      return originalFetch(...args);
    };
  });
  let release!: () => void;
  const first = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/timelines/public?*", async route => {
    calls++;
    if (calls === 1) { await first; await route.abort("internetdisconnected"); }
    else if (!(await page.evaluate(() => navigator.onLine))) await route.abort("internetdisconnected");
    else await route.continue();
  });
  await page.goto("/");
  await expect.poll(() => calls).toBe(1);
  const draft = page.getByRole("searchbox").first();
  await draft.fill("borrador QA");
  await context.setOffline(true);
  release();
  const notice = page.getByRole("status").filter({ hasText: "No tienes conexión." });
  await expect(notice).toBeVisible();
  await notice.getByRole("button", { name: "Reintentar" }).click();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { qaFeedAttempts: number }).qaFeedAttempts)).toBeGreaterThanOrEqual(2);
  await expect(draft).toHaveValue("borrador QA");
  await context.setOffline(false);
  await expect.poll(() => calls).toBeGreaterThanOrEqual(2);
  await expect(draft).toHaveValue("borrador QA");
  await page.unrouteAll({ behavior: "wait" });
});

test("a server error is not shown as offline and the feed can be retried", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/timelines/public?*", route => ++attempts === 1 ? route.fulfill({ status: 500, headers: cors, json: { detail: "secret traceback" } }) : route.continue());
  await page.goto("/");
  await expect(page.locator("main").getByRole("alert").getByText("No pudimos cargar las publicaciones")).toBeVisible();
  await expect(page.getByText("No tienes conexión. Revisa tu internet e inténtalo de nuevo.")).toHaveCount(0);
  await page.locator("main").getByRole("alert").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.locator("main").getByRole("alert").getByText("No pudimos cargar las publicaciones")).toHaveCount(0);
  expect(attempts).toBeGreaterThanOrEqual(2);
});

test("pagination failure never shows the end and retry recovers", async ({ page }) => {
  let fail = true;
  await page.route("**/api/v1/timelines/public?*", route => {
    const query = new URL(route.request().url()).searchParams;
    // La página siguiente se pide por posición o, en «Recientes», desde la última vista.
    const offset = Number(query.get("offset")) || Number(query.get("max_id"));
    if (offset && fail) return route.fulfill({ status: 500, headers: cors, json: { detail: "QA" } });
    return route.fulfill({ headers: cors, json: offset ? [] : Array.from({ length: 15 }, (_, index) => fixture(index + 1)) });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ver más" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("No pudimos cargar más publicaciones");
  await expect(page.getByText("Ya llegaste al final.")).toHaveCount(0);
  fail = false;
  await page.getByRole("button", { name: "Reintentar más publicaciones" }).click();
  await expect(page.getByText("Ya llegaste al final.")).toBeVisible();
  await page.getByRole("link", { name: "Volver arriba" }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Volver arriba" }).click();
  await expect(page).toHaveURL(/#feed-start$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before);
});

test("empty feed does not show an end-of-feed message", async ({ page }) => {
  await page.route("**/api/v1/timelines/public?*", route => route.fulfill({ headers: cors, json: [] }));
  await page.goto("/");
  await expect(page.getByText("Aquí todavía no se ha hablado de nada. ¡Sé el primero!")).toBeVisible();
  await expect(page.getByText("Ya llegaste al final.")).toHaveCount(0);
});

test("search distinguishes initial, empty, populated and failed states", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByText("Escribe al menos 2 caracteres en el buscador.")).toBeVisible();
  let mode: "empty" | "result" | "error" = "empty";
  await page.route("**/api/v1/search/posts?*", route => mode === "error" ? route.fulfill({ status: 500, headers: cors, json: { detail: "QA" } }) : route.fulfill({ headers: cors, json: mode === "empty" ? [] : [fixture(987)] }));
  await page.goto("/search?q=busqueda-qa");
  const empty = page.getByText("No encontramos publicaciones para «busqueda-qa».");
  await expect(empty).toBeVisible();
  await page.getByRole("link", { name: "Explorar comunidades" }).click();
  await expect(page).toHaveURL(/\/communities$/);
  await page.goto("/search?q=busqueda-qa");
  await expect(empty).toBeVisible();
  await page.getByRole("link", { name: "Limpiar búsqueda" }).click();
  await expect(page).toHaveURL(/\/search$/);
  mode = "result";
  await page.goto("/search?q=busqueda-qa");
  await expect(page.getByText("Publicación QA 987")).toBeVisible();
  await expect(empty).toHaveCount(0);
  mode = "error";
  await page.goto("/search?q=busqueda-qa");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(empty).toHaveCount(0);
});

test("post load failure offers retry instead of a false 404", async ({ page }) => {
  const token = await tokenFor(page);
  const created = await page.request.post(`${api}/communities/noticias/posts`, { headers: { Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" }, data: { title: "Reintento QA" } });
  const { id } = await created.json() as { id: number };
  let attempts = 0;
  await page.route(`**/api/v1/posts/${id}`, route => ++attempts === 1 ? route.fulfill({ status: 503, headers: cors, json: { detail: "secret traceback" } }) : route.continue());
  await page.goto(`/post/${id}`);
  await expect(page.locator("main").getByRole("alert").getByText("No pudimos cargar esta publicación. Inténtalo de nuevo.")).toBeVisible();
  await expect(page.getByText("No encontramos esa publicación.")).toHaveCount(0);
  await page.locator("main").getByRole("alert").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByRole("heading", { name: "Reintento QA" })).toBeVisible();
});

test("archived community keeps comments readable without offering edits or replies", async ({ page }) => {
  const token = await tokenFor(page, "admin_qa");
  const headers = { Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" };
  const slug = `qa-arch-${Date.now()}`;
  expect((await page.request.post(`${api}/communities`, { headers, data: { slug, name: "Archivada QA" } })).status()).toBe(201);
  const post = await page.request.post(`${api}/communities/${slug}/posts`, { headers, data: { title: "Archivo QA" } });
  expect(post.status()).toBe(201);
  const { id } = await post.json() as { id: number };
  expect((await page.request.post(`${api}/posts/${id}/comments`, { headers, data: { body: "Comentario de archivo" } })).status()).toBe(201);
  expect((await page.request.post(`${api}/admin/communities/${slug}/archive`, { headers })).ok()).toBeTruthy();
  await page.addInitScript(value => localStorage.setItem("klk_token", value), token);
  await page.goto(`/post/${id}`);
  await expect(page.getByText("Esta comunidad está archivada: puedes leerla, pero ya no admite publicaciones ni comentarios.")).toBeVisible();
  await expect(page.getByText("Comentario de archivo")).toBeVisible();
  const comment = page.locator("main").getByRole("listitem").filter({ hasText: "Comentario de archivo" });
  await expect(comment.getByRole("button", { name: "Responder" })).toHaveCount(0);
  await comment.getByRole("button", { name: "Opciones del comentario" }).click();
  await expect(page.getByRole("menuitem", { name: "Editar", exact: true })).toHaveCount(0);
});

test("post confirmation follows success, closes, and does not return on reload", async ({ page }) => {
  const token = await tokenFor(page);
  await page.addInitScript(value => localStorage.setItem("klk_token", value), token);
  await page.goto("/submit");
  await page.getByLabel("Comunidad", { exact: true }).selectOption("noticias");
  await page.getByLabel("Título").fill("Confirmación QA");
  await page.locator("main").getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(page).toHaveURL(/\/post\/\d+$/);
  const status = page.getByRole("status").filter({ hasText: "Tu publicación se creó correctamente." });
  await expect(status).toHaveCount(1);
  await status.getByRole("button", { name: "Cerrar" }).click();
  await expect(status).toHaveCount(0);
  await page.reload();
  await expect(status).toHaveCount(0);
});

test("post confirmation expires automatically", async ({ page }) => {
  const token = await tokenFor(page);
  await page.addInitScript(value => localStorage.setItem("klk_token", value), token);
  await page.clock.install();
  await page.goto("/submit");
  await page.getByLabel("Comunidad", { exact: true }).selectOption("noticias");
  await page.getByLabel("Título").fill("Expiración QA");
  await page.locator("main").getByRole("button", { name: "Publicar", exact: true }).click();
  const status = page.getByRole("status").filter({ hasText: "Tu publicación se creó correctamente." });
  await expect(status).toHaveCount(1);
  await page.clock.runFor(6100);
  await expect(status).toHaveCount(0);
});

test("failed post keeps the draft and never shows success", async ({ page }) => {
  const token = await tokenFor(page);
  await page.addInitScript(value => localStorage.setItem("klk_token", value), token);
  await page.route("**/api/v1/communities/noticias/posts", route => route.request().method() === "POST" ? route.fulfill({ status: 500, headers: cors, json: { detail: "private" } }) : route.continue());
  await page.goto("/submit");
  await page.getByLabel("Comunidad", { exact: true }).selectOption("noticias");
  await page.getByLabel("Título").fill("Borrador QA");
  await page.locator("main").getByRole("button", { name: "Publicar", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toBeVisible();
  await expect(page.getByText("Tu publicación se creó correctamente.")).toHaveCount(0);
  await expect(page.getByLabel("Título")).toHaveValue("Borrador QA");
});

test("retrying while still offline does not wipe the posts already on screen", async ({ page, context }) => {
  await page.route("**/api/v1/timelines/public?*", async route => {
    if (!(await page.evaluate(() => navigator.onLine))) return route.abort("internetdisconnected");
    return route.fulfill({ headers: cors, json: [fixture(1), fixture(2)] });
  });
  await page.goto("/");
  await expect(page.getByText("Publicación QA 2")).toBeVisible();
  await context.setOffline(true);
  const failed = page.waitForEvent("requestfailed", request => request.url().includes("/timelines/public?"));
  await page.getByRole("status").filter({ hasText: "No tienes conexión." }).getByRole("button", { name: "Reintentar" }).click();
  await failed;
  await expect(page.getByText("Publicación QA 2")).toBeVisible();
  await expect(page.locator("main").getByText("No pudimos cargar las publicaciones")).toHaveCount(0);
  await context.setOffline(false);
});
