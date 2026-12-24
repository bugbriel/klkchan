import { expect, test } from "@playwright/test";

const origin = "http://127.0.0.1:8100/api/v1";

test.use({ locale: "en-US" });

// El servidor de pruebas no tiene clave de DeepL: aquí se comprueba la pantalla.
test("a translated post can be switched back to the original", async ({ page }) => {
  const auth = await page.request.post(`${origin}/auth/token`, { form: { username: "advertiser_qa", password: "QA-test-password-1" }, headers: { "X-KLK-CSRF": "1" } });
  const { access_token } = await auth.json() as { access_token: string };
  const headers = { Authorization: `Bearer ${access_token}`, "X-KLK-CSRF": "1" };
  const post = await (await page.request.post(`${origin}/communities/noticias/posts`, { headers, data: { title: "Se fue la luz otra vez", body: "No hay quien aguante el calor" } })).json() as { id: number };
  await page.route("**/api/v1/translations", route => {
    const { posts } = route.request().postDataJSON() as { posts: number[] };
    return route.fulfill({
      headers: { "access-control-allow-origin": "http://localhost:3100", "access-control-allow-credentials": "true" },
      json: { enabled: true, posts: Object.fromEntries(posts.map(id => [id, { title: "The power is out again", body: "Nobody can stand the heat" }])), comments: {} },
    });
  });

  await page.goto(`/post/${post.id}`);
  const main = page.locator("main");
  await expect(main.getByRole("heading", { name: "The power is out again" })).toBeVisible();
  await expect(main.getByText("Nobody can stand the heat")).toBeVisible();
  await main.getByRole("button", { name: "Translated · Show original" }).click();
  await expect(main.getByRole("heading", { name: "Se fue la luz otra vez" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Show translation" })).toBeVisible();
});
