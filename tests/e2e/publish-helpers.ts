import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { enterLoginCode, requestCode } from "./helpers";

/** Pasos del quiz de publicación, compartidos por las pruebas de publicar y de pagar. */

const COLORS = ["#0f766e", "#d97706", "#334155", "#be123c", "#4d7c0f", "#7c3aed"];

async function photo(index: number) {
  const buffer = await sharp({
    create: { width: 1200, height: 900, channels: 3, background: COLORS[index % COLORS.length]! },
  })
    .jpeg({ quality: 80 })
    .toBuffer();
  return { name: `foto-${index + 1}.jpg`, mimeType: "image/jpeg", buffer };
}

export const photos = (count: number) =>
  Promise.all(Array.from({ length: count }, (_, i) => photo(i)));

/** DNI y WhatsApp distintos en cada corrida: así un aviso no choca con el de otra prueba. */
export function randomDni() {
  return String(20_000_000 + Math.floor(Math.random() * 29_000_000));
}
/** Apellido que no aparece en ningún texto del sitio (la prueba de privacidad lo busca en el HTML). */
export function randomLastName() {
  const letters = "bcdfghjklmnpqrstvwxz";
  const tail = Array.from({ length: 8 }, () => letters[Math.floor(Math.random() * letters.length)]);
  return `Zq${tail.join("")}`;
}
export function randomWhatsapp() {
  return `2323 ${String(400_000 + Math.floor(Math.random() * 599_999))}`;
}

export function group(page: Page, name: RegExp) {
  return page.getByRole("group", { name });
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

export async function startDraft(page: Page) {
  await page.goto("/publicar");
  await expect(
    page.getByRole("heading", { name: "Alquilá tu propiedad sin inmobiliarias llamándote" }),
  ).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("link", { name: "Publicar mi propiedad" }).click();
  await page.getByRole("radio", { name: "Depto" }).click();
  await page.waitForURL("**/publicar/ubicacion");
}

export async function fillLocation(page: Page, locality = "Luján") {
  await page.getByLabel("Localidad", { exact: true }).selectOption({ label: locality });
  const map = page.getByTestId("location-map");
  await expect(map).toBeVisible();
  await expect(page.getByTestId("location-map-canvas")).toHaveAttribute("data-ready", "true", {
    timeout: 20_000,
  });
  // El pin queda fijo en el centro: se ubica moviendo el mapa (acá, con las flechas del teclado).
  await map.locator("canvas").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("Los inquilinos van a ver una zona aproximada")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Guardar ubicación" }).click();
  await page.waitForURL("**/publicar/caracteristicas");
}

export async function fillFeatures(page: Page) {
  await group(page, /^Ambientes/)
    .getByRole("button", { name: "2", exact: true })
    .click();
  await group(page, /^Dormitorios/)
    .getByRole("button", { name: "1", exact: true })
    .click();
  await group(page, /^Baños/)
    .getByRole("button", { name: "1", exact: true })
    .click();
  for (const legend of [/cochera/, /patio/, /mascotas/, /amoblado/]) {
    await group(page, legend).getByRole("button", { name: "No" }).click();
  }
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Guardar características" }).click();
  await page.waitForURL("**/publicar/condiciones");
}

export async function fillConditions(page: Page) {
  const price = page.getByLabel("Precio por mes", { exact: true });
  await price.pressSequentially("450000");
  await expect(price).toHaveValue("450.000");
  await page.getByRole("button", { name: "Sin expensas" }).click();
  await group(page, /^Garantías/)
    .getByRole("button", { name: "Recibo de sueldo" })
    .click();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Guardar y subir fotos" }).click();
  await page.waitForURL("**/publicar/fotos");
}

export async function choosePhotos(page: Page, count: number) {
  await page.getByTestId("photo-input").setInputFiles(await photos(count));
}

export async function waitForReadyPhotos(page: Page, count: number) {
  await expect(page.getByTestId("photo-ready")).toHaveCount(count, { timeout: 60_000 });
}

export async function fillTitle(page: Page, description?: string, locality = "Luján") {
  await page.waitForURL("**/publicar/titulo");
  await expect(page.getByLabel("Título", { exact: true })).toHaveValue(
    new RegExp(`Depto 2 ambientes en ${locality}`),
  );
  if (description) await page.getByLabel(/Descripción/).fill(description);
  await page.getByRole("button", { name: "Cargar mis datos" }).click();
  await page.waitForURL("**/publicar/tus-datos");
}

export async function login(page: Page, email: string) {
  await expect(page.getByRole("heading", { name: "Ingresá para seguir" })).toBeVisible();
  await page.getByRole("link", { name: "Entrar con un código por email" }).click();
  await requestCode(page, email);
  await enterLoginCode(page, email);
}

export async function fillOwner(page: Page) {
  await page.waitForURL("**/publicar/tus-datos");
  await expect(page.getByRole("heading", { name: "Tus datos" })).toBeVisible();
  await page.getByLabel("Nombre", { exact: true }).fill("Ana");
  await page.getByLabel("Apellido", { exact: true }).fill(randomLastName());
  await page.getByLabel("DNI", { exact: true }).fill(randomDni());
  const whatsapp = page.getByLabel("WhatsApp", { exact: true });
  await whatsapp.fill("123");
  await page.getByRole("button", { name: "Ver vista previa de la publicación" }).click();
  await expect(page.getByText(/Revisá el teléfono.*Por ejemplo/)).toBeVisible();
  await whatsapp.fill(randomWhatsapp());
  await expect(page.getByRole("link", { name: "Probá tu WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/5492323\d{6}$/,
  );
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Ver vista previa de la publicación" }).click();
  await page.waitForURL("**/publicar/vista-previa");
}
