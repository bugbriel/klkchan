import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Ninguna página puede desbordarse a lo ancho, ni con nombres y palabras muy largas.
// Las reglas por tramo están al final de src/app/globals.css.
const origin = "http://127.0.0.1:8100/api/v1";
const PASSWORD = "QA-test-password-1";
const LONG = "Supercalifragilisticoespialidosodominicanoabsolutamentelarguisimo";
const PHONES_AND_TABLETS = [320, 375, 393, 430, 768];
const DESKTOPS = [1024, 1280, 1920];

async function account(request: APIRequestContext, name: string) {
  await request.post(`${origin}/auth/register`, { headers: { "X-KLK-CSRF": "1" }, data: { username: name, email: `${name}@example.com`, password: PASSWORD } });
  const auth = await request.post(`${origin}/auth/token`, { form: { username: name, password: PASSWORD }, headers: { "X-KLK-CSRF": "1" } });
  const token = (await auth.json() as { access_token: string }).access_token;
  return { name, token, headers: { Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" } };
}

async function created<T = { id: number }>(response: Promise<import("@playwright/test").APIResponse>) {
  const r = await response;
  expect(r.ok(), `${r.url()} → ${r.status()}`).toBe(true);
  return (r.status() === 204 ? null : await r.json()) as T;
}

/** Lo que se sale por la derecha, para que el fallo diga qué elemento fue. */
function overflow(width: number) {
  const scroll = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (scroll <= width) return "";
  // Los de más afuera primero, sin la barra inferior (se estira con la página) ni los trazos de los iconos.
  const out = Array.from(document.body.querySelectorAll<HTMLElement>("*"))
    .filter(e => !e.closest(".mobile-nav, .site-shell svg, .sr-only, .skip-link"))
    .filter(e => e.getBoundingClientRect().right > width + 1 || (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).overflowX === "visible" && !e.matches(".site-shell, .site-layout, main, main > div")))
    .slice(0, 4).map(e => `${e.tagName.toLowerCase()}.${(e.getAttribute("class") ?? "").slice(0, 40)}`);
  return `mide ${scroll}px: ${out.join(", ")}`;
}

async function check(page: Page, path: string, ready: string, widths: number[]) {
  await page.setViewportSize({ width: widths[0], height: 800 });
  await page.goto(path);
  await expect(page.locator(ready).first(), `${path} no cargó`).toBeVisible();
  await page.waitForLoadState("networkidle", { timeout: 3000 }).catch(() => {});
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    expect.soft(await page.evaluate(overflow, width), `${path} a ${width}px`).toBe("");
  }
}

test("no page overflows sideways at phone, tablet and desktop widths", async ({ browser, request }) => {
  test.setTimeout(240_000);
  const stamp = Date.now() % 100000;
  const me = await account(request, `WWWWWWWWWWWWWWWWWWW${stamp}`.slice(-24));
  const friend = await account(request, `amigo_${stamp}`);
  const admin = await account(request, "admin_qa");
  await created(request.patch(`${origin}/users/me`, { headers: me.headers, data: { display_name: "W".repeat(50), bio: `${LONG}${LONG} https://example.com/${"a".repeat(120)}` } }));
  const slug = `comunidad-con-un-nombre-muy-largo-${stamp}`.slice(0, 40);
  await created(request.post(`${origin}/communities`, { headers: me.headers, data: { slug, name: "Comunidadconunnombrelarguisimosinespaciosparaprobar", description: LONG.repeat(3) } }));
  await created(request.patch(`${origin}/communities/${slug}`, { headers: me.headers, data: { rules: [LONG + LONG, "Respeta a los demás"] } }));
  const post = await created(request.post(`${origin}/communities/${slug}/posts`, { headers: me.headers, data: {
    title: LONG.repeat(3).slice(0, 190),
    body: `${LONG}${LONG}\n\nhttps://example.com/${"ruta".repeat(60)}\n\n\`\`\`\n${"x".repeat(200)}\n\`\`\`\n\n> ${LONG}${LONG}\n\n- ${LONG}${LONG}\n\n#etiquetalarguisimasinespaciosparaprobarelancho`,
    url: `https://subdominio-muy-largo-de-prueba.ejemplo.com.do/${"ruta".repeat(30)}`,
  } }));
  let parent: number | null = null;
  for (let level = 0; level < 10; level++) {
    const author = level % 2 ? me : friend;
    parent = (await created<{ id: number }>(request.post(`${origin}/posts/${post.id}/comments`, { headers: author.headers, data: { body: level % 3 === 0 ? LONG + LONG : "Una respuesta con texto normal dentro de un hilo muy anidado.", parent_id: parent } }))).id;
  }
  await created(request.put(`${origin}/posts/${post.id}/save`, { headers: me.headers }));
  await created(request.post(`${origin}/posts/${post.id}/report`, { headers: friend.headers, data: { reason: LONG + LONG } }));
  await created(request.post(`${origin}/chat/${me.name}`, { headers: friend.headers, data: { body: LONG + LONG } }));

  const signedIn: [string, string][] = [
    ["/", ".post-card"], [`/u/${me.name}`, ".post-card"], [`/post/${post.id}`, "#main-content li[id^='comment-']"], [`/c/${slug}`, ".post-card"],
    [`/c/${slug}/manage`, "textarea"], ["/communities", ".community-card"], ["/communities/new", "#main-content form"], ["/explore", ".post-card"], ["/submit", "#main-content form"],
    [`/search?q=${LONG}`, ".post-card"], ["/tag/etiquetalarguisimasinespaciosparaprobarelancho", ".post-card"], ["/saved", ".post-card"],
    [`/chat?u=${friend.name}`, ".chat-messages li"], ["/notifications", ".notice"],
    ["/settings/account", ".settings form"], ["/settings/profile", ".settings form"], ["/settings/preferences", ".settings-choice"],
  ];
  const administration: [string, string][] = [
    ["/admin", ".stat-card"], ["/admin/moderation", ".mod-item"], ["/admin/content", ".user-row"], ["/admin/communities", ".user-row"],
    ["/admin/users", ".user-row"], ["/admin/ads", ".admin-content .panel"], ["/admin/settings", ".roles-table"], ["/admin/audit", ".audit-row"],
  ];
  const visitor: [string, string][] = [
    ["/", ".post-card"], [`/post/${post.id}`, "#main-content li[id^='comment-']"], [`/u/${me.name}`, ".profile-card"],
    ["/login", "#main-content form"], ["/register", "#main-content form"], ["/rules", ".policy-page"], ["/privacy", ".policy-page"],
  ];

  try {
    for (const [widths, touch] of [[PHONES_AND_TABLETS, true], [DESKTOPS, false]] as const) {
      for (const [who, pages] of [[me, signedIn], [admin, administration], [null, visitor]] as const) {
        const context = await browser.newContext({ baseURL: "http://localhost:3100", locale: "es-DO", isMobile: touch, hasTouch: touch });
        const page = await context.newPage();
        if (who) await page.addInitScript(token => localStorage.setItem("klk_token", token), who.token);
        for (const [path, ready] of pages) await check(page, path, ready, [...widths]);

        // En el celular más pequeño, el hilo más hondo sigue siendo legible y su menú no se sale.
        if (who === me && touch) {
          await page.setViewportSize({ width: 320, height: 640 });
          await page.goto(`/post/${post.id}`);
          await expect(page.locator(`#comment-${parent}`)).toBeVisible();
          const narrowest = await page.locator("[id^='comment-'] .md").evaluateAll(list => Math.min(...list.map(e => e.getBoundingClientRect().width)));
          expect(narrowest, "columna de texto del comentario más anidado").toBeGreaterThan(120);
          await page.locator(`#comment-${parent}`).getByRole("button", { name: "Opciones del comentario" }).click();
          const menu = (await page.getByRole("menu").boundingBox())!;
          expect(menu.x).toBeGreaterThanOrEqual(0);
          expect(menu.x + menu.width).toBeLessThanOrEqual(320);
        }
        await context.close();
      }
    }
  } finally {
    // La base es compartida con las demás pruebas: la publicación larga no se queda en el inicio.
    await request.delete(`${origin}/posts/${post.id}`, { headers: me.headers });
    await request.post(`${origin}/admin/communities/${slug}/archive`, { headers: admin.headers });
  }
});
