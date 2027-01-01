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

test("an admin pins a poll, votes, ends it and takes it down", async ({ page, context, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(context, request, "open");
  await open(page, "/kecarna");
  await page.getByRole("button", { name: "Vytvořit anketu" }).click();
  const form = page.getByRole("dialog", { name: "Nová anketa" });
  await form.getByLabel("Otázka").fill("Kde budeme koukat?");
  await form.getByLabel("Možnost 1", { exact: true }).fill("U mě v garáži");
  await form.getByRole("button", { name: "Připnout anketu" }).click();
  await expect(form.getByRole("alert")).toHaveText("Vyplň aspoň dvě možnosti.");
  await form.getByLabel("Možnost 2", { exact: true }).fill("V hospodě");
  await form.getByRole("button", { name: "Přidat možnost" }).click();
  await form.getByLabel("Možnost 3", { exact: true }).fill("V hale");
  await form.getByRole("button", { name: "Připnout anketu" }).click();
  await expect(form).toHaveCount(0);

  const poll = page.getByRole("region", { name: "Připnutá anketa" });
  await poll.getByRole("button", { name: "V hospodě, 0 hlasů" }).click();
  await expect(poll.getByRole("button", { name: "V hospodě, 1 hlas" })).toHaveAttribute("aria-pressed", "true");
  await poll.getByRole("button", { name: "V hale, 0 hlasů" }).click();
  await expect(poll.getByRole("button", { name: "V hospodě, 0 hlasů" })).toBeVisible();

  // everybody can look up who voted for what
  await expect(poll.getByText("Tester", { exact: true })).toHaveCount(0);
  await poll.getByRole("button", { name: "Kdo jak hlasoval" }).click();
  await expect(poll.getByText("Tester", { exact: true })).toBeVisible();
  await poll.getByRole("button", { name: "Skrýt jména" }).click();

  // a vote that does not get through is taken back and said
  await request.post(`${MOCK}/__fail`, { data: { on: true } });
  await poll.getByRole("button", { name: /^U mě v garáži/ }).click();
  await expect(poll.getByRole("alert")).toBeVisible();
  await expect(poll.getByRole("button", { name: "V hale, 1 hlas" })).toHaveAttribute("aria-pressed", "true");
  await request.post(`${MOCK}/__fail`, { data: { on: false } });

  // writing folds it to one line, it does not go away
  await composer(page).fill("Hlasujte!");
  await expect(poll.getByText("Kde budeme koukat?")).toBeVisible();
  await expect(poll.getByRole("button", { name: "V hale, 1 hlas" })).toBeHidden();
  await composer(page).press("Enter");
  await expect(thread(page).getByText("Hlasujte!")).toBeVisible();
  await composer(page).blur();

  // somebody who has voted opens the kecárna to a single line
  await page.reload();
  await expect(poll.getByText("Tvůj hlas: V hale · 1 hlas")).toBeVisible();
  await expect(poll.getByRole("button", { name: "V hale, 1 hlas" })).toBeHidden();
  await poll.getByRole("button", { name: /Kde budeme koukat/ }).click();
  await poll.getByRole("button", { name: "Ukončit hlasování" }).click();
  await expect(poll.getByRole("button", { name: "V hospodě, 0 hlasů" })).toBeDisabled();
  await poll.getByRole("button", { name: "Odepnout" }).click();
  await expect(poll).toHaveCount(0);
});

test("a long poll on a small phone leaves the line you write into on screen", async ({ page, context, request }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await signIn(context, request, "open");
  await request.post(`${MOCK}/rest/v1/rpc/create_chat_poll`, {
    data: { p_question: "Kdy vyrazíme na OKTAGON do Prahy?", p_options: Array.from({ length: 10 }, (_, i) => `Možnost ${i + 1}`) },
  });
  await open(page, "/kecarna");
  const poll = page.getByRole("region", { name: "Připnutá anketa" });
  await poll.getByRole("button", { name: /^Možnost 10,/ }).click();
  await expect(poll.getByRole("button", { name: "Možnost 10, 1 hlas" })).toBeVisible();
  // a real click: it fails if the bottom bar covers the field
  await composer(page).click({ timeout: 3_000 });
  await expect(composer(page)).toBeFocused();
});
