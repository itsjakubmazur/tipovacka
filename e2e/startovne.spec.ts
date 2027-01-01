import { expect, test, type Page } from "@playwright/test";
import { MOCK, signIn } from "./session";

// Startovné paid in advance: the popup, the lock on tipping, the treasurer.

async function open(page: Page, path: string) {
  await page.goto(path);
  await page.addLocatorHandler(page.getByRole("button", { name: "Pokračovat" }), (button) => button.click());
}
const firstFight = (page: Page) => page.locator("[id^=fight-]").first();
const popup = (page: Page) => page.getByRole("dialog", { name: "Startovné se platí předem" });

test("nothing can be tipped before paying, one tap opens it", async ({ page, context, request }) => {
  const event = await signIn(context, request, "unpaid");
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, `/events/${event}`);
  await expect(page.getByRole("img", { name: "QR platba" })).toBeVisible();
  await expect(page.getByText("OKTAGON 101 Tester").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("70 Kč", { exact: true }).filter({ visible: true })).toBeVisible();

  // the card can be read, a tap on a fighter leads back to the payment
  const pick = firstFight(page).getByRole("button", { name: /^Tipnout/ }).first();
  await page.locator("[id^=fight-]").nth(2).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Zaplatit startovné" }).click();
  await expect(page.getByRole("heading", { name: "Nejdřív startovné" })).toBeInViewport();
  await pick.click();
  await expect(pick).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("heading", { name: "Nejdřív startovné" })).toBeInViewport();

  await page.getByRole("button", { name: "Zaplatil/a jsem" }).click();
  await expect(page.getByRole("heading", { name: "Nejdřív startovné" })).toHaveCount(0);
  await pick.click();
  await firstFight(page).getByRole("button", { name: "KO/TKO" }).click();
  await firstFight(page).getByRole("button", { name: "2. kolo" }).click();
  await expect(firstFight(page).getByText("Uloženo.")).toBeVisible();
});

test("a failed confirmation says so and keeps tipping shut", async ({ page, context, request }) => {
  const event = await signIn(context, request, "unpaid");
  await open(page, `/events/${event}`);
  const confirm = page.getByRole("button", { name: "Zaplatil/a jsem" });
  await expect(confirm).toBeVisible();
  await request.post(`${MOCK}/__fail`, { data: { on: true } });
  await confirm.click();
  await expect(page.getByText("Nepodařilo se to uložit.")).toBeVisible();
  await expect(confirm).toBeEnabled();
});

test("a payment the treasurer took back cannot be confirmed again", async ({ page, context, request }) => {
  const event = await signIn(context, request, "revoked");
  await open(page, `/events/${event}`);
  await expect(page.getByRole("heading", { name: "Platba nedorazila" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Zaplatil|Potvrdit a tipovat/ })).toHaveCount(0);
});

test("the treasurer sees who paid, takes one back and sends the pot", async ({ page, context, request }) => {
  const event = await signIn(context, request, "done");
  await open(page, `/admin/events/${event}`);
  await expect(page.getByText("(15× 70 Kč)").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Zrušit platbu: Hák" }).click();
  await expect(page.getByText("(14× 70 Kč)").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Zrušeno, tipy se nepočítají").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Potvrdit platbu: Hák" }).click();
  await expect(page.getByText("(15× 70 Kč)").filter({ visible: true })).toBeVisible();

  await expect(page.getByRole("img", { name: "QR platba" })).toBeVisible();
  await page.getByRole("button", { name: "Výhru jsem odeslal/a" }).click();
  await expect(page.getByText("Výhra je odeslaná.")).toBeVisible();
});

test("the popup comes back next launch until told not to", async ({ browser, request }) => {
  const context = await browser.newContext();
  await signIn(context, request, "open", { announcement: true });
  let page = await context.newPage();
  await open(page, "/events");
  await popup(page).getByRole("button", { name: "Rozumím" }).click();
  await expect(popup(page)).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(4000);
  await expect(popup(page)).toHaveCount(0);

  // a new tab has its own session, like the app opened again
  await page.close();
  page = await context.newPage();
  await open(page, "/events");
  await popup(page).getByRole("button", { name: "Již nezobrazovat" }).click();
  await page.close();
  page = await context.newPage();
  await open(page, "/events");
  await page.waitForTimeout(5000);
  await expect(popup(page)).toHaveCount(0);
  await context.close();
});

test("no popup while a gala tipped under the old rules is open", async ({ page, context, request }) => {
  const event = await signIn(context, request, "open", { announcement: true });
  await request.post(`${MOCK}/__patch`, { data: { table: "events", id: event, values: { prepaid: false } } });
  await request.post("/api/internal/revalidate", {
    headers: { authorization: "Bearer test" },
    data: { table: "events", tag: `event-${event}` },
  });
  await open(page, "/events");
  await page.waitForTimeout(4000);
  await expect(popup(page)).toHaveCount(0);
});

test("the amount and account can be changed in admin", async ({ page, context, request }) => {
  await signIn(context, request, "open");
  await open(page, "/admin");
  const amount = page.getByLabel("Částka v Kč");
  await expect(amount).toHaveValue("70");
  const form = page.locator("form").filter({ has: amount });
  await amount.fill("0");
  await form.getByRole("button", { name: "Uložit" }).click();
  await expect(form.getByRole("alert")).toContainText("Částka musí být");
  await amount.fill("100");
  const sent = page.waitForRequest(/rpc\/admin_set_startovne$/);
  await form.getByRole("button", { name: "Uložit" }).click();
  expect((await sent).postDataJSON()).toEqual({ new_account: "2000145399/0800", new_czk: 100 });
  await expect(form.getByRole("button", { name: "Uloženo" })).toBeVisible();
});
