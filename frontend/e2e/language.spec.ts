import { expect, test } from "@playwright/test";

test.use({ locale: "en-US" });

test("an English browser gets the site in English and the choice can be changed", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("KLKChan — Where everything gets talked about");
  await expect(page.locator("header").getByRole("link", { name: "Log in" })).toBeVisible();
  await expect(page.locator("main").getByRole("heading", { name: "Home" })).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Username or email").fill("nobody_here");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.locator("main").getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Wrong username or password");

  await page.getByRole("button", { name: "Ver en español" }).click();
  await expect(page.locator("header").getByRole("link", { name: "Entrar" })).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("button", { name: "View in English" })).toBeVisible();
});
