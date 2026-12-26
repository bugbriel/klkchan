import { expect, test, type APIRequestContext } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

async function account(request: APIRequestContext, name: string) {
  await request.post(`${origin}/auth/register`, { headers: { "X-KLK-CSRF": "1" }, data: { username: name, email: `${name}@example.com`, password: "QA-test-password-1" } });
  const auth = await request.post(`${origin}/auth/token`, { form: { username: name, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const token = (await auth.json() as { access_token: string }).access_token;
  return { token, headers: { Authorization: `Bearer ${token}`, "X-KLK-CSRF": "1" } };
}

test("secondary actions live in the three-dot menu and counters use the singular", async ({ page, browser }) => {
  const name = `menu_${Date.now() % 1000000}`;
  const me = await account(page.request, name);
  const post = await (await page.request.post(`${origin}/communities/noticias/posts`, { headers: me.headers, data: { title: "Mi publicación con menú", body: "texto" } })).json() as { id: number };
  await page.request.post(`${origin}/posts/${post.id}/comments`, { headers: me.headers, data: { body: "mi comentario" } });
  // Los puntos los da el voto de otra persona.
  const other = await browser.newContext({ baseURL: "http://localhost:3100", locale: "es-DO" });
  const second = await other.newPage();
  const visitor = await account(second.request, `visita_${Date.now() % 1000000}`);
  expect((await second.request.put(`${origin}/posts/${post.id}/vote`, { headers: visitor.headers, data: { value: 1 } })).ok()).toBe(true);
  await page.addInitScript(token => localStorage.setItem("klk_token", token), me.token);
  await page.goto(`/post/${post.id}`);
  const main = page.locator("main");

  // A la vista solo quedan comentar, compartir y guardar.
  const actions = main.locator(".post-actions");
  await expect(actions.getByRole("button")).toHaveText(["Compartir", "Guardar"]);
  const trigger = main.getByRole("button", { name: "Opciones de la publicación" });
  await trigger.click();
  await expect(page.getByRole("menuitem")).toHaveText(["Editar", "Marcar spoiler", "Eliminar"]);
  await expect(page.getByRole("menuitem", { name: "Editar" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("menuitem", { name: "Eliminar" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await main.getByRole("button", { name: "Opciones del comentario" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Editar", "Eliminar"]);
  await main.getByRole("heading", { name: "1 comentario" }).click(); // fuera: se cierra
  await expect(page.getByRole("menu")).toHaveCount(0);

  // La tarjeta de perfil dice «1 punto», «1 publicación», «1 comentario».
  await page.goto(`/u/${name}`);
  const card = main.locator(".profile-card");
  await expect(card.locator(".profile-points")).toHaveText("1 punto");
  await expect(card.locator(".profile-counts dt")).toHaveText(["Publicación", "Comentario", "Medallas"]);

  // Quien no es el autor solo puede denunciar; sin sesión no hay menú.
  await second.goto(`/post/${post.id}`);
  await expect(second.locator("main .post-actions")).toBeVisible();
  await expect(second.getByRole("button", { name: "Opciones de la publicación" })).toHaveCount(0);
  await second.addInitScript(token => localStorage.setItem("klk_token", token), visitor.token);
  await second.goto(`/post/${post.id}`);
  await second.getByRole("button", { name: "Opciones de la publicación" }).click();
  await expect(second.getByRole("menuitem")).toHaveText(["Denunciar"]);
  second.once("dialog", dialog => void dialog.accept("Es una prueba de denuncia"));
  await second.getByRole("menuitem", { name: "Denunciar" }).click();
  await expect(second.locator("main")).toContainText("Gracias, los moderadores la revisarán.");
  await other.close();
});
