import { expect, test, type APIRequestContext } from "@playwright/test";

const api = "http://127.0.0.1:8100/api/v1";

async function session(request: APIRequestContext) {
  const auth = await request.post(`${api}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  return { token: access_token, headers: { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" } };
}
const create = async (request: APIRequestContext, headers: Record<string, string>, path: string, data: object) => {
  const response = await request.post(`${api}${path}`, { headers, data });
  expect(response.ok()).toBeTruthy();
  return (await response.json() as { id: number }).id;
};

test("long threads load by pages, and new or linked comments are never left out", async ({ page }) => {
  const me = await session(page.request);
  const post = await create(page.request, me.headers, "/communities/noticias/posts", { title: "Hilo largo QA" });
  const ids: number[] = [];
  for (let i = 0; i < 35; i++) ids.push(await create(page.request, me.headers, `/posts/${post}/comments`, { body: `Comentario ${i}` }));
  await page.addInitScript(token => localStorage.setItem("klk_token", token), me.token);

  await page.goto(`/post/${post}`);
  const items = page.locator('li[id^="comment-"]');
  await expect(items).toHaveCount(30);
  await page.getByRole("button", { name: "Ver más comentarios" }).click();
  await expect(items).toHaveCount(35);
  await expect(page.getByRole("button", { name: "Ver más comentarios" })).toHaveCount(0);

  // Un comentario nuevo se ve aunque por orden caiga en otra página.
  await page.reload();
  await expect(items).toHaveCount(30);
  const editor = page.locator(`#comment-form-${post}`).getByRole("textbox");
  await editor.fill("Acabo de llegar");
  await page.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(page.getByText("Acabo de llegar", { exact: true })).toBeVisible();

  // Un enlace a un comentario lejano lo trae y lo enfoca.
  await page.goto("/");
  await page.goto(`/post/${post}#comment-${ids[34]}`);
  await expect(page.locator(`#comment-${ids[34]}`)).toBeFocused();
});

test("«Ver más» on recent posts continues after the last one even if new posts arrived", async ({ page }) => {
  const me = await session(page.request);
  for (let i = 0; i < 20; i++) await create(page.request, me.headers, "/communities/noticias/posts", { title: `Cursor QA ${i}` });
  await page.goto("/explore");
  await page.getByRole("button", { name: "Recientes" }).click();
  const cards = page.locator("main .post-card");
  await expect(cards.first()).toContainText("Cursor QA 19");
  await expect(cards).toHaveCount(15);
  await create(page.request, me.headers, "/communities/noticias/posts", { title: "Cursor QA recién llegada" });
  const next = page.waitForRequest(r => r.url().includes("max_id="));
  await page.getByRole("button", { name: "Ver más", exact: true }).click();
  await next;
  await expect.poll(() => cards.count()).toBeGreaterThan(15);
  // La que estaba en la frontera aparece una sola vez, sin repetirse por la recién llegada.
  await expect(cards.getByText("Cursor QA 5", { exact: true })).toHaveCount(1);
  await expect(cards.getByText("Cursor QA 4", { exact: true })).toHaveCount(1);
  await expect(cards.nth(15)).toContainText("Cursor QA 4");
});

test("a very long thread shows its first replies and loads the rest on request", async ({ page }) => {
  const me = await session(page.request);
  const post = await create(page.request, me.headers, "/communities/noticias/posts", { title: "Muchas respuestas QA" });
  const root = await create(page.request, me.headers, `/posts/${post}/comments`, { body: "Raíz" });
  for (let i = 0; i < 33; i++) await create(page.request, me.headers, `/posts/${post}/comments`, { body: `Respuesta ${i}`, parent_id: root });
  await page.addInitScript(token => localStorage.setItem("klk_token", token), me.token);

  await page.goto(`/post/${post}`);
  const items = page.locator('li[id^="comment-"]');
  await expect(items).toHaveCount(31);
  await page.getByRole("button", { name: "Ver más respuestas (3)" }).click();
  await expect(items).toHaveCount(34);
  await expect(page.getByRole("button", { name: /Ver más respuestas/ })).toHaveCount(0);
});

