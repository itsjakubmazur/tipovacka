import { expect, test, type Page } from "@playwright/test";
import { MOCK, signIn } from "./session";

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.addLocatorHandler(page.getByRole("button", { name: "Pokračovat" }), (button) => button.click());
}

const thread = (page: Page) => page.getByRole("log", { name: "Zprávy" });
const composer = (page: Page) => page.getByRole("textbox", { name: "Zpráva" });
const stored = async (page: Page) =>
  (await (await page.request.get(`${MOCK}/rest/v1/event_comments?order=created_at.desc&limit=1`)).json())[0];

test("a message with a mention lands in the shared kecárna", async ({ page, context, request }) => {
  await signIn(context, request, "open");
  await open(page, "/kecarna");
  await composer(page).pressSequentially("hele @");
  const offer = page.getByRole("list", { name: "Koho zmínit" }).getByRole("button").first();
  const nickname = (await offer.textContent())!;
  await offer.click();
  await expect(composer(page)).toHaveValue(`hele @${nickname} `);
  await composer(page).pressSequentially("tipuješ?");
  // typing straight on must not shuffle the letters
  await expect(composer(page)).toHaveValue(`hele @${nickname} tipuješ?`);
  await page.getByRole("button", { name: "Odeslat" }).click();

  await expect(thread(page).getByText("tipuješ?")).toBeVisible();
  await expect(composer(page)).toHaveValue("");
  expect((await stored(page)).mentions).toHaveLength(1);
});

test("replying quotes the message and a reaction shows up", async ({ page, context, request }) => {
  await signIn(context, request, "open");
  await open(page, "/kecarna");
  const message = thread(page).getByRole("button", { name: "Beru auto, dvě místa volný", exact: true });
  await message.click();
  await page.getByRole("button", { name: "Odpovědět" }).click();
  await composer(page).fill("Jedno beru");
  await composer(page).press("Enter");
  await expect(thread(page).getByRole("button", { name: "Jedno beru", exact: true })).toBeVisible();
  expect((await stored(page)).reply_to).toBeTruthy();

  await message.click();
  await page.getByRole("button", { name: "Reagovat 😂" }).click();
  const chip = thread(page).getByRole("button", { name: "😂 1" });
  await expect(chip).toBeVisible();
});

test("a message written without signal waits and sends itself", async ({ page, context, request }) => {
  await signIn(context, request, "open");
  await open(page, "/kecarna");
  await expect(thread(page).getByText("Jedu s tebou")).toBeVisible();
  await request.post(`${MOCK}/__fail`, { data: { on: true } });
  await composer(page).fill("Slyšíte mě?");
  await composer(page).press("Enter");
  await expect(page.getByText("Čeká na signál")).toBeVisible();

  await request.post(`${MOCK}/__fail`, { data: { on: false } });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText("Čeká na signál")).toHaveCount(0);
  await expect(thread(page).getByRole("button", { name: "Slyšíte mě?", exact: true })).toBeVisible();
});

test("the bar counts new messages until you read them, and a gala opens the same thread", async ({ page, context, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const event = await signIn(context, request, "open");
  await open(page, `/events/${event}`);
  const link = page.getByRole("link", { name: /Kecárna/ }).last();
  await expect(link).toContainText("nových zpráv");
  await page.getByRole("button", { name: /Otevřít kecárnu/ }).click();
  await expect(page.getByRole("dialog", { name: "Kecárna" }).getByText("Jedu s tebou")).toBeVisible();
  await page.getByRole("button", { name: "Zavřít" }).last().click();
  await expect(link).not.toContainText("nových zpráv");
});

test("the install card stays off the line you write into", async ({ page, context, request }) => {
  await signIn(context, request, "open");
  await page.goto("/events");
  const card = page.getByRole("dialog", { name: "Přidat tipovačku na plochu" });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await page.goto("/kecarna");
  await expect(page.getByRole("textbox", { name: "Zpráva" })).toBeVisible();
  await page.waitForTimeout(3_500);
  await expect(card).toHaveCount(0);
});
