import { test, expect, type Page } from "@playwright/test";

async function login(page: Page, username: string) {
  await page.goto("/login?next=/ads");
  await page.getByLabel("Usuario o correo").fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill("QA-test-password-1");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === "/ads");
}

test("real QA backend: company → draft → admin review → measured feed → aggregate metrics → edit", async ({ page, browser }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page, "advertiser_qa");
  await page.getByRole("link", { name: "Continuar como @advertiser_qa" }).click();
  await page.getByLabel("Nombre de empresa").fill("Negocio piloto QA");
  await page.getByRole("button", { name: "Crear empresa", exact: true }).click();
  await expect(page.getByText(/Saldo de prueba: 0/)).toBeVisible();
  await page.getByLabel("Título", { exact: true }).fill("Campaña piloto real");
  await page.getByLabel("URL de imagen").fill("http://localhost:3100/ads/coffee-example.svg");
  await page.getByLabel("Enlace del anuncio").fill("https://example.com/qa");
  await page.getByLabel("Noticias", { exact: true }).check();
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByRole("heading", { name: "Campaña piloto real" })).toBeVisible();
  await page.getByRole("button", { name: "Enviar a revisión" }).click();
  await expect(page.getByText(/En revisión · Revisión/)).toBeVisible();

  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const admin = await adminContext.newPage();
  await login(admin, "admin_qa");
  await admin.goto("/ads/review");
  await admin.getByLabel("Empresa #", { exact: true }).fill("1");
  await admin.getByLabel("Créditos QA", { exact: true }).fill("2");
  await admin.getByRole("button", { name: "Asignar saldo de prueba" }).click();
  await expect(admin.getByRole("status")).toContainText("Créditos ficticios asignados");
  await admin.getByRole("button", { name: "Aprobar en QA" }).click();
  await expect(admin.getByText("No hay campañas pendientes.")).toBeVisible();

  // A reviewer/owner preview has no delivery or impression measurement.
  await page.reload();
  await page.getByText("Vista previa (no cuenta impresiones)").click();
  await page.getByRole("button", { name: "Ver métricas #1" }).click();
  await expect(page.locator("dl")).toContainText("Impresiones0");

  const viewerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const viewer = await viewerContext.newPage();
  await login(viewer, "viewer_qa");
  const impression = viewer.waitForResponse(async r => r.url().includes("/events") && r.request().postDataJSON()?.kind === "impression" && r.status() === 200);
  await viewer.goto("/c/noticias");
  await viewer.getByTestId("served-ad").scrollIntoViewIfNeeded();
  expect((await (await impression).json()).charged_credits).toBe(1);
  await viewer.screenshot({ path: "qa-artifacts/ads-qa-served.png", fullPage: true });
  // Second delivery to the same account records a view but cannot charge again.
  const second = viewer.waitForResponse(r => r.url().includes("/events") && r.request().postDataJSON()?.kind === "impression" && r.status() === 200);
  await viewer.reload();
  await viewer.getByTestId("served-ad").scrollIntoViewIfNeeded();
  expect((await (await second).json()).charged_credits).toBe(0);
  await viewer.route("https://example.com/**", route => route.fulfill({ body: "QA destination" }));
  const click = viewer.waitForResponse(r => r.url().includes("/events") && r.request().postDataJSON()?.kind === "click");
  await viewer.getByRole("link", { name: /Visitar sitio/ }).click();
  expect((await click).status()).toBe(200);
  await page.getByRole("button", { name: "Ver métricas #1" }).click();
  await expect(page.locator("dl")).toContainText("Impresiones2");
  await expect(page.locator("dl")).toContainText("Cuentas únicas1");
  await expect(page.locator("dl")).toContainText("Clics1");
  await expect(page.locator("dl")).toContainText("Créditos consumidos1");
  await expect(page.getByText(/Saldo de prueba: 1 créditos/)).toBeVisible();
  await expect(page.getByText(/Consumo 1\/10 créditos/)).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "qa-artifacts/ads-qa-metrics.png", fullPage: true });
  await page.getByRole("button", { name: "Editar campaña #1" }).click();
  await page.getByLabel("Enlace del anuncio").fill("https://example.com/changed");
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect(page.getByText(/Borrador · Revisión/)).toBeVisible();
  await viewer.reload();
  await expect(viewer.getByTestId("served-ad")).toHaveCount(0);
  await viewerContext.close();
  await adminContext.close();
});
