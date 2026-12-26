import { expect, test, type Locator, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

async function signIn(page: Page) {
  const response = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await response.json() as { access_token: string };
  await page.addInitScript(token => localStorage.setItem("klk_token", token), access_token);
}
// Selecciona una palabra dentro del editor visual, como lo haría el usuario arrastrando.
const select = async (area: Locator, word: string) => {
  await area.evaluate((el, text) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const start = node.textContent!.indexOf(text);
      if (start < 0) continue;
      (el as HTMLElement).focus();
      getSelection()!.setBaseAndExtent(node, start, node, start + text.length);
      return;
    }
    throw new Error(`No está: ${text}`);
  }, word);
  await area.page().waitForTimeout(100); // el editor recoge la selección en el siguiente ciclo
};

test("toolbar formats text and spoilers stay hidden until asked", async ({ page }, info) => {
  await signIn(page);
  await page.goto("/submit?c=noticias");
  const main = page.locator("main");
  const body = page.getByRole("textbox", { name: "Texto" });
  await expect(main.getByRole("toolbar")).toBeVisible();
  await expect(main).not.toContainText("**"); // la ayuda ya no enseña símbolos

  await page.getByLabel("Título").fill("Final secreto de la película");
  await body.fill("El villano gana al final");
  await select(body, "villano");
  await page.getByRole("button", { name: "Negrita" }).click();
  await select(body, "gana al final");
  await page.getByRole("button", { name: "Ocultar como spoiler" }).click();
  // Se ve el resultado mientras se escribe, sin símbolos.
  await expect(body.locator("strong", { hasText: "villano" })).toBeVisible();
  await expect(body.locator("[data-spoiler]", { hasText: "gana al final" })).toBeVisible();
  await expect(body).toHaveText("El villano gana al final");
  await page.screenshot({ path: info.outputPath("editor.png") });

  await page.getByLabel("Marcar como spoiler").check();
  await page.getByRole("button", { name: "Publicar", exact: true }).last().click();
  await expect(page).toHaveURL(/\/post\/\d+$/);
  const cover = page.getByRole("button", { name: "Ver spoiler" });
  await expect(cover).toBeVisible();
  await expect(main.getByRole("button", { name: /Spoiler: pulsa/ })).toHaveCount(0); // tapado por completo
  await page.screenshot({ path: info.outputPath("covered.png") });
  await cover.click();
  const hidden = main.getByRole("button", { name: /Spoiler: pulsa/ });
  await expect(main.getByText("gana al final")).toBeHidden();
  await hidden.click();
  await expect(main.getByText("gana al final")).toBeVisible();

  // En las listas, revelar no abre la publicación.
  await page.goto("/");
  await page.getByRole("button", { name: "Ver spoiler" }).first().click();
  await expect(page).toHaveURL("http://localhost:3100/");

  // Los comentarios tienen el mismo editor.
  await page.getByRole("link", { name: "Final secreto de la película" }).first().click();
  const comment = page.getByRole("textbox", { name: "Comentario" });
  await comment.fill("muere el héroe");
  await select(comment, "muere el héroe");
  await page.getByRole("button", { name: "Ocultar como spoiler" }).click();
  await page.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(comment).toHaveText(""); // el cuadro se vacía al publicar
  await expect(main.locator("li").getByRole("button", { name: /Spoiler: pulsa/ })).toBeVisible();
  await expect(main.getByText("muere el héroe")).toBeHidden();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.screenshot({ path: info.outputPath("mobile.png"), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("a spoiler image stays blurred and cannot be opened until revealed", async ({ page }, info) => {
  await signIn(page);
  const token = await page.request.post(`${origin}/auth/token`, { form: { username: "viewer_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const headers = { Authorization: `Bearer ${(await token.json() as { access_token: string }).access_token}` };
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpiIQAAAABJRU5ErkJggg==", "base64");
  const uploaded = await page.request.post(`${origin}/uploads`, { headers, multipart: { file: { name: "escena.png", mimeType: "image/png", buffer: png } } });
  const { url } = await uploaded.json() as { url: string };
  const created = await page.request.post(`${origin}/communities/noticias/posts`, { headers, data: { title: "Escena final", image_url: url, is_spoiler: true } });
  const { id } = await created.json() as { id: number };

  await page.goto(`/post/${id}`);
  const cover = page.getByRole("button", { name: "Ver spoiler" });
  await expect(cover).toBeVisible();
  const blurred = page.locator(".spoiler-blur");
  await expect(blurred.locator("img.post-image")).toHaveCount(1);
  expect(await blurred.evaluate(el => getComputedStyle(el).filter)).toContain("blur");
  expect(await blurred.evaluate(el => (el as HTMLElement).inert)).toBe(true); // no se puede abrir la imagen
  await page.screenshot({ path: info.outputPath("image-covered.png") });
  await cover.click();
  await expect(page.locator(".spoiler-blur")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Ver la imagen completa" })).toBeVisible();
});

test("typing shortcuts apply the format and editing keeps it", async ({ page }) => {
  await signIn(page);
  await page.goto("/submit?c=noticias");
  const body = page.getByRole("textbox", { name: "Texto" });
  await expect(body).toBeVisible(); // el editor aparece cuando la página ya responde
  await page.getByLabel("Título").fill("Atajos del editor");
  await body.click();
  await page.keyboard.type("Muy **fuerte** y ||secreto|| con 2 * 3");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- uno");
  await page.keyboard.press("Enter");
  await page.keyboard.type("dos");
  await expect(body.locator("strong")).toHaveText("fuerte");
  await expect(body.locator("li")).toHaveCount(2);
  await expect(body).not.toContainText("**");
  await page.getByRole("button", { name: "Publicar", exact: true }).last().click();
  await expect(page).toHaveURL(/\/post\/\d+$/);
  const published = page.locator("main .post-body").first();
  await expect(published.locator("strong")).toHaveText("fuerte");
  await expect(published.locator("li")).toHaveCount(2);
  await expect(published).toContainText("2 * 3");

  await page.locator("main").getByRole("button", { name: "Opciones de la publicación" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  const editing = page.getByRole("textbox", { name: "Texto" });
  await expect(editing.locator("strong")).toHaveText("fuerte");
  await expect(editing.locator("[data-spoiler]")).toHaveText("secreto");
  await expect(editing.locator("li")).toHaveCount(2);
});

test("reddit style typing hides the text and the tag can be added from the post", async ({ page }) => {
  await signIn(page);
  await page.goto("/submit?c=noticias");
  const body = page.getByRole("textbox", { name: "Texto" });
  await expect(body).toBeVisible();
  await page.getByLabel("Título").fill("Spoiler al estilo Reddit");
  await body.click();
  await page.keyboard.type("Al final >!gana el bueno!< seguro");
  await expect(body.locator("[data-spoiler]")).toHaveText("gana el bueno");
  await page.getByRole("button", { name: "Publicar", exact: true }).last().click();
  await expect(page).toHaveURL(/\/post\/\d+$/);
  const main = page.locator("main");
  await expect(main.getByRole("button", { name: /Spoiler: pulsa/ })).toBeVisible();
  await expect(main.locator(".post-body")).not.toContainText(">!");

  await main.getByRole("button", { name: "Opciones de la publicación" }).click();
  await page.getByRole("menuitem", { name: "Marcar spoiler" }).click();
  await expect(main.locator(".spoiler-badge")).toBeVisible();
  await expect(main.getByRole("button", { name: "Ver spoiler" })).toBeVisible();
  await main.getByRole("button", { name: "Opciones de la publicación" }).click();
  await page.getByRole("menuitem", { name: "Quitar spoiler" }).click();
  await expect(main.locator(".spoiler-badge")).toHaveCount(0);
});

test("an image in a comment can be hidden as spoiler", async ({ page }) => {
  await signIn(page);
  await page.goto("/submit?c=noticias");
  await expect(page.getByRole("textbox", { name: "Texto" })).toBeVisible();
  await page.getByLabel("Título").fill("Comentario con imagen tapada");
  await page.getByRole("button", { name: "Publicar", exact: true }).last().click();
  await expect(page).toHaveURL(/\/post\/\d+$/);
  const main = page.locator("main");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpEHgAAAABJRU5ErkJggg==", "base64");
  await main.locator('input[type="file"]').setInputFiles({ name: "final.png", mimeType: "image/png", buffer: png });
  await main.getByLabel("Imagen con spoiler").check();
  await main.getByRole("button", { name: "Comentar", exact: true }).click();
  await expect(main.getByRole("button", { name: "Ver spoiler" })).toBeVisible();
  await main.getByRole("button", { name: "Ver spoiler" }).click();
  await expect(main.getByRole("img", { name: "Imagen del comentario" })).toBeVisible();
});
