import { expect, test } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

test("a deleted comment leaves the page and the count", async ({ page }) => {
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  const headers = { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" };
  const post = await (await page.request.post(`${origin}/communities/noticias/posts`, { headers, data: { title: "Borrado de comentarios" } })).json() as { id: number };
  const comment = async (body: string, parent_id?: number) =>
    (await (await page.request.post(`${origin}/posts/${post.id}/comments`, { headers, data: { body, parent_id } })).json()).id as number;
  const root = await comment("comentario raíz");
  await comment("respuesta que se borra", root);

  await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
  page.on("dialog", dialog => dialog.accept());
  await page.goto(`/post/${post.id}`);
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "2 comentarios" })).toBeVisible();

  await main.getByRole("listitem").filter({ hasText: "respuesta que se borra" }).last().getByRole("button", { name: "Opciones del comentario" }).first().click();
  await page.getByRole("menuitem", { name: "Eliminar" }).click();
  await expect(main.getByText("respuesta que se borra")).toHaveCount(0);
  await expect(main.getByText("[eliminado]")).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "1 comentario" })).toBeVisible();
  await expect(main.getByRole("link", { name: "1 comentario" })).toBeVisible();

  await main.getByRole("listitem").filter({ hasText: "comentario raíz" }).getByRole("button", { name: "Opciones del comentario" }).first().click();
  await page.getByRole("menuitem", { name: "Eliminar" }).click();
  await expect(main.getByText("comentario raíz")).toHaveCount(0);
  await expect(main.getByText("Nadie ha comentado todavía")).toBeVisible();
  await expect(main.getByRole("heading", { name: "0 comentarios" })).toBeVisible();
});
