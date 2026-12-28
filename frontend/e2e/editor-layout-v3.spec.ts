import { expect, test } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

test("loading the editor does not move an open comment action menu", async ({ page }) => {
  const origin = "http://127.0.0.1:8100/api/v1";
  const csrf = { "X-KLK-CSRF": "1" };
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: csrf });
  expect(auth.ok()).toBeTruthy();
  const { access_token } = await auth.json() as { access_token: string };
  const headers = { ...csrf, Authorization: `Bearer ${access_token}` };
  const created = await page.request.post(`${origin}/communities/noticias/posts`, { headers, data: { title: "Estabilidad de editor QA" } });
  expect(created.ok()).toBeTruthy();
  const { id: postId } = await created.json() as { id: number };
  const response = await page.request.post(`${origin}/posts/${postId}/comments`, { headers, data: { body: "Comentario estable QA" } });
  expect(response.ok()).toBeTruthy();
  const { id: commentId } = await response.json() as { id: number };

  const chunks = path.resolve(".next-ads-test/static/chunks");
  const names = (await readdir(chunks)).filter(name => name.endsWith(".js"));
  const matches: string[] = [];
  for (const name of names) if ((await readFile(path.join(chunks, name), "utf8")).includes("editor-placeholder")) matches.push(name);
  expect(matches).toHaveLength(1);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/_next/static/chunks/${matches[0]}`, async route => { await gate; await route.continue(); });
  try {
    await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
    await page.goto(`/post/${postId}`, { waitUntil: "domcontentloaded" });
    const comment = page.locator(`#comment-${commentId}`);
    await expect(comment.getByText("Comentario estable QA")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Cargando editor" })).toBeVisible();
    const trigger = comment.getByRole("button", { name: "Opciones del comentario" });
    await trigger.click();
    const edit = page.getByRole("menuitem", { name: "Editar", exact: true });
    const before = await edit.boundingBox();
    expect(before).not.toBeNull();
    release();
    await expect(page.getByRole("textbox", { name: "Comentario" })).toBeVisible();
    const after = await edit.boundingBox();
    expect(after).not.toBeNull();
    expect(Math.abs(after!.y - before!.y)).toBeLessThanOrEqual(1);
    await edit.click();
    await expect(comment.getByRole("textbox", { name: "Texto" })).toHaveText("Comentario estable QA");
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
});
