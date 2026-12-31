import { expect, test, type Page } from "@playwright/test";
import { MOCK, signIn } from "./session";

// Everything a signed-in tipper does on a gala, against e2e/mock/supabase.mjs.
// Look things up by role or as visible: while a page streams in, React keeps a
// second, hidden copy of a section in the document for a few milliseconds.

/** The belt ceremony greets a new device once; get it out of the way. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.addLocatorHandler(page.getByRole("button", { name: "Pokračovat" }), (button) => button.click());
}

const firstFight = (page: Page) => page.locator("[id^=fight-]").first();

async function tipFirstFight(page: Page) {
  const card = firstFight(page);
  await card.getByRole("button", { name: /^Tipnout/ }).first().click();
  await card.getByRole("button", { name: "KO/TKO" }).click();
  await card.getByRole("button", { name: "2. kolo" }).click();
  return card;
}

const expectTipped = async (page: Page) => {
  const card = firstFight(page);
  await expect(card.getByRole("button", { name: /^Tipnout/ }).first()).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("button", { name: "KO/TKO" })).toHaveAttribute("aria-pressed", "true");
  await expect(card.getByRole("button", { name: "2. kolo" })).toHaveAttribute("aria-pressed", "true");
};

test("a tip saves and survives a reload", async ({ page, context, request }) => {
  const event = await signIn(context, request, "open");
  await open(page, `/events/${event}`);
  const card = await tipFirstFight(page);
  await expect(card.getByText("Uloženo.")).toBeVisible();
  await page.reload();
  await expectTipped(page);
});

test("a tip made without signal waits in the phone and sends itself", async ({ page, context, request }) => {
  const event = await signIn(context, request, "open");
  await open(page, `/events/${event}`);
  await expect(firstFight(page).getByRole("button", { name: /^Tipnout/ }).first()).toBeVisible();

  await request.post(`${MOCK}/__fail`, { data: { on: true } });
  const card = await tipFirstFight(page);
  await expect(card.getByText("Bez signálu, tip čeká v telefonu.")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("tip-queue") ?? "[]").length)).toBe(1);

  await request.post(`${MOCK}/__fail`, { data: { on: false } });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("tip-queue") ?? "[]").length)).toBe(0);
  await page.reload();
  await expectTipped(page);
});

test("after the lock nothing can be picked", async ({ page, context, request }) => {
  const event = await signIn(context, request, "live");
  await open(page, `/events/${event}`);
  await expect(page.getByRole("button", { name: "Karty na stůl: kdo na koho tipl" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Tipnout/ })).toHaveCount(0);
});

test("a graded gala leads with the main event, the rest are lines with your tip", async ({ page, context, request }) => {
  const event = await signIn(context, request, "done");
  await open(page, `/events/${event}`);
  const party = (n: number) => page.locator("[id^=fight-]").nth(n).getByText("Jak tipovala parta").filter({ visible: true });
  await expect(party(0)).toBeVisible();

  const second = page.locator("[id^=fight-]").nth(1);
  const row = second.getByRole("button").first();
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await expect(row.getByText("Tvůj tip")).toBeVisible();
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(party(1)).toBeVisible();
});

test("the kecárna bubble keeps off the payment QR", async ({ page, context, request }) => {
  const event = await signIn(context, request, "unpaid");
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, `/events/${event}`);
  const qr = page.getByRole("img", { name: "QR platba" });
  await expect(qr).toBeVisible();
  const bubble = page.locator('button[aria-label^="Otevřít kecárnu"]');

  // reaching up is what normally brings the bubble back
  const scrollUpTo = async (y: number) => {
    await page.evaluate((to) => window.scrollTo(0, to + 300), y);
    await page.waitForTimeout(100);
    await page.evaluate((to) => window.scrollTo(0, to), y);
  };
  const qrTop = await qr.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  await scrollUpTo(qrTop - 844 + 160);
  await expect(bubble).toHaveAttribute("aria-hidden", "true");
  await scrollUpTo(qrTop + 200);
  await expect(bubble).toHaveAttribute("aria-hidden", "false");
});

test("full cards are remembered until folded again", async ({ page, context, request }) => {
  const event = await signIn(context, request, "done");
  await open(page, `/events/${event}`);
  const full = page.locator("#fights").getByText("Jak tipovala parta").filter({ visible: true });
  await expect(full).toHaveCount(1);
  await page.getByRole("button", { name: "Rozbalit vše" }).click();
  await expect(full).toHaveCount(6);
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === "card_view")?.value).toBe("full");
  await page.reload();
  await expect(full).toHaveCount(6);
  await page.getByRole("button", { name: "Sbalit vše" }).click();
  await expect(full).toHaveCount(1);
  await expect.poll(async () => (await context.cookies()).find((c) => c.name === "card_view")?.value).toBe("rows");
});

test("the duel is drawn at the deadline, its table and the belt are on show", async ({ page, context, request }) => {
  let event = await signIn(context, request, "open");
  await open(page, `/events/${event}`);
  await expect(firstFight(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tvůj souboj" })).toHaveCount(0);
  await page.goto("/leaderboard?view=duels");
  await expect(page.getByText("Souboje se teprve rozlosují").filter({ visible: true })).toBeVisible();

  event = await signIn(context, request, "live");
  await page.goto(`/events/${event}`);
  await expect(page.getByRole("heading", { name: "Tvůj souboj" })).toBeVisible();
  await page.goto("/leaderboard?view=duels");
  await expect(page.getByRole("heading", { name: "Tabulka soubojů" })).toBeVisible();
  await page.goto("/leaderboard?view=history");
  await expect(page.getByText("Pás drží").filter({ visible: true })).toBeVisible();
});

test("no signed-in page crashes or scrolls sideways", async ({ page, context, request }) => {
  const event = await signIn(context, request, "done");
  await page.setViewportSize({ width: 360, height: 780 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  for (const path of ["/events", `/events/${event}`, "/leaderboard", "/leaderboard?view=season", "/fighters", "/fighters/f0000000-0000-4000-8000-000000000003", "/groups", "/pravidla", "/profile", "/admin"]) {
    await open(page, path);
    await expect(page.locator("h1").first()).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("the fight detail introduces both men and can pick one", async ({ page, context, request }) => {
  const event = await signIn(context, request, "open");
  await page.setViewportSize({ width: 360, height: 780 });
  await open(page, `/events/${event}`);
  const card = firstFight(page);
  await card.getByRole("button", { name: "O zápase" }).click();
  const detail = page.getByRole("dialog", { name: / vs / });
  await expect(detail.getByText("Vyhrané zápasy")).toBeVisible();
  const pick = detail.getByRole("button", { name: /^Tipnout: / });
  const first = await pick.textContent();
  await detail.getByRole("button", { name: /^Ukázat: / }).click();
  await expect(pick).not.toHaveText(first!);
  await pick.click();
  await expect(detail).toHaveCount(0);
  await expect(card.getByRole("button", { name: /^Tipnout/ }).nth(1)).toHaveAttribute("aria-pressed", "true");

  await card.getByRole("button", { name: "O zápase" }).click();
  await expect(detail).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
});

test("the opponent's tips stay covered until rubbed off", async ({ page, context, request }) => {
  const event = await signIn(context, request, "live");
  await page.goto(`/events/${event}`);
  // raw mouse moves would go into the belt ceremony on top
  await page.getByRole("button", { name: "Pokračovat" }).click();
  const cover = page.locator("canvas");
  await expect(page.getByText("Setři prstem")).toBeVisible();
  // the party's tips would give it away, so they wait
  const party = page.getByRole("button", { name: "Karty na stůl: kdo na koho tipl" });
  await expect(party).toHaveAttribute("aria-expanded", "false");

  await cover.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = (await cover.boundingBox())!;
  for (const y of [0.2, 0.5, 0.8]) {
    await page.mouse.move(box.x + 5, box.y + box.height * y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 5, box.y + box.height * y, { steps: 8 });
    await page.mouse.up();
  }
  await expect(page.getByRole("button", { name: "Ukázat rovnou" })).toHaveCount(0);
  await expect(party).toHaveAttribute("aria-expanded", "true");
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Co tipl/ })).toBeVisible();
  await expect(page.getByText("Setři prstem")).toHaveCount(0);
});

test("locked badges say what is missing", async ({ page, context, request }) => {
  await signIn(context, request, "open");
  await open(page, "/profile");
  await expect(page.getByRole("heading", { name: /^Odznaky/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /, zatím zamčený$/ }).first()).toBeVisible();
});
