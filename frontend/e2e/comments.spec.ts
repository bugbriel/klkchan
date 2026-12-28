import { expect, test } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const origin = "http://127.0.0.1:8100/api/v1";

for (const method of ["keyboard", "fill"] as const) test(`editing a comment replaces text via ${method} in the payload, response and reload`, async ({ page }, testInfo) => {
  const original = "Original QA ñ";
  const edited = "Reemplazo QA ñ";
  const evidence: Record<string, unknown> = { original, edited };
  try {
    const auth = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
    expect(auth.ok()).toBeTruthy();
    const { access_token } = await auth.json() as { access_token: string };
    const headers = { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" };
    const postResponse = await page.request.post(`${origin}/communities/noticias/posts`, { headers, data: { title: "Edición instrumentada QA" } });
    expect(postResponse.ok()).toBeTruthy();
    const { id: postId } = await postResponse.json() as { id: number };
    const createResponse = await page.request.post(`${origin}/posts/${postId}/comments`, { headers, data: { body: original } });
    expect(createResponse.ok()).toBeTruthy();
    const { id: commentId } = await createResponse.json() as { id: number };
    await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
    await page.goto(`/post/${postId}`);
    const comment = page.locator(`#comment-${commentId}`);
    await expect(comment.getByText(original, { exact: true })).toBeVisible();
    await comment.getByRole("button", { name: "Opciones del comentario" }).click();
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click();
    const editor = comment.getByRole("textbox", { name: "Texto" });
    if (method === "keyboard") {
      await expect(editor).toHaveText(original);
      await editor.click();
      await page.keyboard.press("ControlOrMeta+A");
      await page.keyboard.insertText(edited);
    } else {
      // Reproduce the original Playwright action immediately after opening the editor.
      await editor.fill(edited);
    }
    evidence.editor = await editor.innerText();
    await expect(editor).toHaveText(edited);
    const responsePromise = page.waitForResponse(response => response.url().endsWith(`/comments/${commentId}`) && response.request().method() === "PATCH");
    await comment.getByRole("button", { name: "Guardar cambios" }).click();
    const response = await responsePromise;
    evidence.payload = response.request().postDataJSON();
    evidence.responseStatus = response.status();
    evidence.responseBody = (await response.json()).body;
    expect(response.ok()).toBeTruthy();
    expect(evidence.payload).toEqual({ body: edited });
    expect(evidence.responseBody).toBe(edited);
    await expect(comment.getByText(edited, { exact: true })).toBeVisible();
    await page.reload();
    const reloaded = page.locator(`#comment-${commentId}`);
    await expect(reloaded.getByText(edited, { exact: true })).toBeVisible();
    evidence.afterReload = await reloaded.locator(".md").first().innerText();
    expect(evidence.afterReload).toBe(edited);
  } finally {
    const data = JSON.stringify(evidence, null, 2);
    await testInfo.attach("comment-edit-evidence.json", { body: Buffer.from(data), contentType: "application/json" });
    const directory = path.resolve(process.env.KLK_COMMENT_EVIDENCE_DIR || "qa-artifacts/comment-edit-evidence");
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, `${method}-${testInfo.project.name}-${testInfo.repeatEachIndex}.json`), data);
  }
});

test("anonymous commenter returns to the post after login", async ({ page }) => {
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  const post = await (await page.request.post(`${origin}/communities/noticias/posts`, { headers: { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" }, data: { title: "Retorno QA" } })).json() as { id: number };
  await page.goto(`/post/${post.id}`);
  await page.locator("main").getByRole("link", { name: "Escribir un comentario" }).click();
  await page.getByRole("link", { name: "Crea una" }).click();
  await page.getByRole("link", { name: "Entra", exact: true }).click();
  await page.getByLabel("Usuario o correo").fill("viewer_qa");
  await page.getByLabel("Contraseña", { exact: true }).fill("QA-test-password-1");
  await page.locator("main").getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/post/${post.id}$`));
  await expect(page.locator("main").getByRole("button", { name: "Comentar" })).toBeVisible();
});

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

for (const lang of ["es", "en"] as const) {
  test(`comment and reply counts update and persist in ${lang}`, async ({ page }) => {
    const auth = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
    const { access_token } = await auth.json() as { access_token: string };
    const headers = { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" };
    const post = await (await page.request.post(`${origin}/communities/noticias/posts`, { headers, data: { title: `Conteo QA ${lang}` } })).json() as { id: number };
    await page.addInitScript(({ token, language }) => { localStorage.setItem("klk_token", token); localStorage.setItem("klk_lang", language); }, { token: access_token, language: lang });
    await page.goto(`/post/${post.id}`);
    const main = page.locator("main");
    const count = (n: number) => lang === "es" ? `${n} ${n === 1 ? "comentario" : "comentarios"}` : `${n} ${n === 1 ? "comment" : "comments"}`;
    await expect(main.getByRole("heading", { name: count(0) })).toBeVisible();
    const empty = main.getByText(lang === "es" ? "Nadie ha comentado todavía. ¡Rompe el hielo!" : "No comments yet. Break the ice!");
    await expect(empty).toBeVisible();
    await main.getByRole("link", { name: lang === "es" ? "Escribir un comentario" : "Write a comment" }).click();
    await expect(main.getByRole("textbox", { name: lang === "es" ? "Comentario" : "Comment" })).toBeFocused();
    await main.locator('[contenteditable="true"]').first().fill("Texto QA sin traducir ñ");
    await main.getByRole("button", { name: lang === "es" ? "Comentar" : "Comment", exact: true }).click();
    await expect(main.getByRole("heading", { name: count(1) })).toBeVisible();
    await expect(empty).toHaveCount(0);
    const original = main.getByRole("listitem").filter({ hasText: "Texto QA sin traducir ñ" }).first();
    const commentId = await original.getAttribute("id");
    const editing = main.locator(`[id="${commentId}"]`);
    await original.getByRole("button", { name: lang === "es" ? "Opciones del comentario" : "Comment options" }).click();
    await page.getByRole("menuitem", { name: lang === "es" ? "Editar" : "Edit", exact: true }).click();
    const editBox = editing.locator('[contenteditable="true"]');
    await expect(editBox).toHaveText("Texto QA sin traducir ñ");
    await expect(editBox).toBeFocused();
    await editBox.fill("Texto editado QA ñ");
    await expect(editBox).toHaveText("Texto editado QA ñ");
    await editing.getByRole("button", { name: lang === "es" ? "Guardar cambios" : "Save changes" }).click();
    const comment = main.getByRole("listitem").filter({ hasText: "Texto editado QA ñ" }).first();
    await expect(comment).toBeVisible();
    await expect(comment.getByText("Texto editado QA ñ", { exact: true })).toBeVisible();
    await comment.getByRole("button", { name: lang === "es" ? "Responder" : "Reply", exact: true }).click();
    await comment.locator('[contenteditable="true"]').fill("Respuesta QA sin traducir ñ");
    await comment.getByRole("button", { name: lang === "es" ? "Responder" : "Reply", exact: true }).last().click();
    await expect(main.getByRole("heading", { name: count(2) })).toBeVisible();
    await page.reload();
    await expect(main.getByRole("heading", { name: count(2) })).toBeVisible();
    await expect(main.getByText("Texto editado QA ñ", { exact: true })).toBeVisible();
    await expect(main.getByText("Respuesta QA sin traducir ñ", { exact: true })).toBeVisible();
    page.on("dialog", dialog => dialog.accept());
    await main.getByRole("listitem").filter({ hasText: "Respuesta QA sin traducir ñ" }).last().getByRole("button", { name: lang === "es" ? "Opciones del comentario" : "Comment options" }).first().click();
    await page.getByRole("menuitem", { name: lang === "es" ? "Eliminar" : "Delete", exact: true }).click();
    await expect(main.getByRole("heading", { name: count(1) })).toBeVisible();
    await main.getByRole("listitem").filter({ hasText: "Texto editado QA ñ" }).first().getByRole("button", { name: lang === "es" ? "Opciones del comentario" : "Comment options" }).first().click();
    await page.getByRole("menuitem", { name: lang === "es" ? "Eliminar" : "Delete", exact: true }).click();
    await expect(main.getByRole("heading", { name: count(0) })).toBeVisible();
    await page.reload();
    await expect(main.getByRole("heading", { name: count(0) })).toBeVisible();
    await expect(empty).toBeVisible();
  });
}
