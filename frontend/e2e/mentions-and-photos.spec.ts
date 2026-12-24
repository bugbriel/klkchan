import { expect, test, type Page } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

async function login(page: Page, username: string) {
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username, password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  return { token: access_token, headers: { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" } };
}

test("a mention links to the profile and notifies", async ({ page }) => {
  const writer = await login(page, "advertiser_qa");
  // Un usuario propio: las demás pruebas cuentan los avisos de las cuentas de ejemplo.
  const name = `mencion_${Date.now() % 1000000}`;
  await page.request.post(`${origin}/auth/register`, { headers: { "X-KLK-CSRF": "1" }, data: { username: name, email: `${name}@example.com`, password: "QA-test-password-1" } });
  const viewer = await login(page, name);
  const post = await (await page.request.post(`${origin}/communities/noticias/posts`, { headers: writer.headers, data: { title: "Te estoy llamando", body: `Mira esto @${name}` } })).json() as { id: number };

  await page.addInitScript(token => localStorage.setItem("klk_token", token), viewer.token);
  await page.goto("/notifications");
  await page.locator("main").getByRole("button", { name: /Te mencionaron/ }).first().click();
  await expect(page).toHaveURL(new RegExp(`/post/${post.id}$`));
  await expect(page.locator("main .post-body").getByRole("link", { name: `@${name}` })).toHaveAttribute("href", `/u/${name}`);
});

test("a photo over the limit is shrunk and uploaded", async ({ page }) => {
  const user = await login(page, "viewer_qa");
  await page.addInitScript(token => localStorage.setItem("klk_token", token), user.token);
  await page.goto("/submit");
  await page.getByRole("tab", { name: "Imagen" }).click();
  // Ruido aleatorio: un PNG así no se comprime y pasa de 4 MB, como una foto grande.
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1500;
    const context = canvas.getContext("2d")!;
    const image = context.createImageData(1500, 1500);
    for (let i = 0; i < image.data.length; i++) image.data[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256);
    context.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const file = Buffer.from(base64, "base64");
  expect(file.length).toBeGreaterThan(5 * 1024 * 1024);
  await page.locator('input[type="file"]').setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: file });
  const preview = page.getByRole("img", { name: "Vista previa" });
  await expect(preview).toBeVisible();
  const saved = await page.request.get((await preview.getAttribute("src"))!);
  expect(saved.headers()["content-type"]).toContain("image/jpeg");
  expect((await saved.body()).length).toBeLessThan(4 * 1024 * 1024);
});
