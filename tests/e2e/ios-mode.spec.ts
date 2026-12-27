import { expect, test, type Page } from "@playwright/test";
import { fakeSupabase } from "./fake-supabase";

const CAPTURES = "trove-fake-native-captures";
const capture = (n: number, capturedAt = new Date().toISOString()) => ({
  id: `40000000-0000-4000-8000-00000000000${n}`,
  sourceUrl: `https://www.instagram.com/p/post${n}/?igsh=track`,
  sharedText: "",
  capturedAt,
});
// Writes only once, so a reload shows what the app really left on the phone.
const seed = (page: Page, captures: object[]) =>
  page.addInitScript(
    ([key, value]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    },
    [CAPTURES, JSON.stringify(captures)] as const,
  );
const left = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "[]").length,
    CAPTURES,
  );
async function signIn(page: Page, email = "a@example.test") {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Code from your email").fill("123456");
  await page.getByRole("button", { name: "Confirm code" }).click();
  await expect(page.getByRole("heading", { name: "My places" })).toBeVisible();
}
async function find(page: Page, name: string, city = "Washington") {
  await page.getByLabel("Restaurant name").fill(name);
  await page.getByLabel("City", { exact: true }).fill(city);
}

test("sign in by code, with clear errors, and stay signed in", async ({
  page,
}) => {
  await fakeSupabase(page);
  await page.goto("/");
  await expect(page.getByText("Demo", { exact: false })).toHaveCount(0);
  await page.getByLabel("Email", { exact: true }).fill("a@example.test");
  await page.getByRole("button", { name: "Email me a code" }).click();
  await page.getByLabel("Code from your email").fill("000000");
  await page.getByRole("button", { name: "Confirm code" }).click();
  await expect(page.getByRole("alert")).toContainText("expired or is invalid");
  await page.getByLabel("Code from your email").fill("123456");
  await page.getByRole("button", { name: "Confirm code" }).click();
  await expect(page.getByRole("heading", { name: "My places" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "My places" })).toBeVisible();
});

test("a link shared while signed out becomes one saved place", async ({
  page,
}) => {
  const backend = await fakeSupabase(page);
  await seed(page, [capture(1, "2026-01-01T00:00:00Z")]);
  await page.goto("/");
  await expect(page.getByText("1 shared link is waiting")).toBeVisible();
  await signIn(page);
  // It predates this sign-in, so the app asks before attaching it.
  expect(await left(page)).toBe(1);
  await page.getByRole("button", { name: "Add to my account" }).click();
  await page.getByRole("link", { name: "Add (1)" }).click();
  expect(await left(page)).toBe(0);
  await page.getByRole("link", { name: /instagram\.com/ }).click();

  await find(page, "Daikaya");
  const branches = page.getByRole("button", { name: /^Daikaya/ });
  await expect(branches).toHaveCount(2);
  await branches.filter({ hasText: "Bethesda" }).click();
  await page.getByLabel("Private note (optional)").fill("Get the ramen");

  // A failed save keeps everything; the retry saves once.
  const rpc = "POST /rest/v1/rpc/trove_confirm_import";
  backend.fail.add(rpc);
  await page.getByRole("button", { name: "Save place" }).click();
  await expect(page.getByRole("alert")).toContainText("Temporary failure");
  await expect(page.getByLabel("Private note (optional)")).toHaveValue(
    "Get the ramen",
  );
  backend.fail.delete(rpc);
  await page.getByRole("button", { name: "Save place" }).click();
  await expect(page.getByRole("heading", { name: "Daikaya" })).toBeVisible();
  await expect(page.getByText("1 Second Branch Rd")).toBeVisible();

  const { places, imports } = backend.account("a@example.test");
  expect(places).toHaveLength(1);
  expect(imports[0].state).toBe("saved");
  expect(imports[0].source_url).toBe("https://www.instagram.com/p/post1/");
  // Only typed text and the place ID are stored, never Apple's address.
  expect(places[0]).toMatchObject({
    name: "Daikaya",
    location: "Washington",
    city: "Washington",
    provider_place_id: "I-DAIKAYA-2",
  });
  expect(JSON.stringify(places)).not.toContain("Second Branch");
});

test("captures stay on the phone until the database has them", async ({
  page,
}) => {
  const backend = await fakeSupabase(page);
  const insert = "POST /rest/v1/trove_imports";
  backend.fail.add(insert);
  await page.goto("/");
  await signIn(page);
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    CAPTURES,
    JSON.stringify([capture(1), capture(2)]),
  ] as const);
  await page.reload();
  await expect(page.getByText("safe on this phone")).toBeVisible();
  expect(await left(page)).toBe(2);
  backend.fail.delete(insert);
  await page.reload();
  await expect(page.getByRole("link", { name: "Add (2)" })).toBeVisible();
  expect(await left(page)).toBe(0);
});

test("a restaurant already saved keeps its note and status", async ({
  page,
}) => {
  const backend = await fakeSupabase(page);
  await page.goto("/");
  await signIn(page);
  for (const note of ["First", ""]) {
    await page.getByRole("link", { name: /^Add/ }).first().click();
    await page
      .getByLabel("Paste a link")
      .fill("Look https://www.instagram.com/reel/x/?utm_source=a");
    await page.getByRole("button", { name: "Continue" }).click();
    await find(page, "Toki");
    await page.getByRole("button", { name: /Toki Underground/ }).click();
    if (note) {
      await page.getByLabel("Private note (optional)").fill(note);
      await page.getByRole("button", { name: "Save place" }).click();
    } else {
      await expect(page.getByText("already in your library")).toBeVisible();
      await page.getByRole("button", { name: "Finish link" }).click();
    }
    await expect(page.getByRole("heading", { name: "Toki" })).toBeVisible();
  }
  const { places } = backend.account("a@example.test");
  expect(places).toHaveLength(1);
  expect(places[0].note).toBe("First");
});

test("offline search offers a retry and a manual save", async ({ page }) => {
  const backend = await fakeSupabase(page);
  await page.goto("/");
  await signIn(page);
  await page.evaluate(() =>
    localStorage.setItem("trove-fake-native-error", "offline"),
  );
  await page.goto("/import/new");
  await find(page, "Pop-up");
  await expect(page.getByText("You appear to be offline")).toBeVisible();
  await page.evaluate(() => localStorage.removeItem("trove-fake-native-error"));
  await page.getByRole("button", { name: "Search again" }).click();
  await expect(page.getByText("No matches")).toBeVisible();
  await page.getByRole("button", { name: /Add it yourself/ }).click();
  await page.getByLabel("Address or area (optional)").fill("14th St market");
  await page.getByRole("button", { name: "Save place" }).click();
  await expect(page.getByRole("heading", { name: "Pop-up" })).toBeVisible();
  expect(backend.account("a@example.test").places[0]).toMatchObject({
    location: "14th St market",
  });
});

test("filter, map, mark been, rate, and restart", async ({ page }) => {
  const backend = await fakeSupabase(page);
  const me = backend.account("a@example.test");
  const row = (n: number, name: string, cuisine: string, ref?: string) => ({
    id: `50000000-0000-4000-8000-00000000000${n}`,
    seed_key: null,
    recognition: null,
    verified_on: null,
    name,
    location: "Washington",
    city: "Washington",
    region: null,
    cuisine,
    tags: [],
    note: "",
    source_url: "",
    status: "want",
    created_at: "2026-12-01T12:00:00Z",
    trove_reviews: null,
    place_provider: ref ? "apple" : null,
    provider_place_id: ref ?? null,
  });
  me.places.push(
    row(1, "Toki", "Japanese", "I-TOKI"),
    row(2, "Pop-up", "Japanese"),
    row(3, "Pasta Bar", "Italian", "I-PASTA"),
  );
  await page.goto("/");
  await signIn(page);
  await page.getByLabel("Cuisine").selectOption("Japanese");
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("button", { name: "Map" }).click();
  // The map gets exactly the filtered places that can be placed on it.
  await expect(
    page.getByText("1 of 2 places have no map location"),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Toki" })).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("trove-fake-native-map")!),
    ),
  ).toEqual([
    { id: me.places[0].id, providerPlaceId: "I-TOKI", title: "Toki" },
  ]);
  await expect(page.getByRole("link", { name: "Directions" })).toHaveAttribute(
    "href",
    "https://maps.apple.com/place?place-id=I-TOKI",
  );
  await page.getByRole("button", { name: "Mark been" }).click();
  await expect(
    page.getByRole("button", { name: "Mark want to go" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Write a review" }).click();
  await page.getByLabel("Food").selectOption("5");
  await page.getByRole("button", { name: "Save review" }).click();
  await expect(page).toHaveURL(/\/map$/); // Reloading sooner aborts the save.
  await page.reload();
  await expect(
    page.getByRole("article", { name: "Toki" }).getByText("Overall 5.0 / 5"),
  ).toBeVisible();
});

test("accounts stay separate, and deletion leaves nothing behind", async ({
  page,
}) => {
  const backend = await fakeSupabase(page);
  await page.goto("/");
  await signIn(page);
  await page.goto("/import/new");
  await find(page, "Toki");
  await page.getByRole("button", { name: /Toki Underground/ }).click();
  await page.getByRole("button", { name: "Save place" }).click();
  await expect(page.getByRole("heading", { name: "Toki" })).toBeVisible();
  await page.getByRole("link", { name: "Your space" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "b@example.test");
  await expect(page.getByText("Add your first place")).toBeVisible();
  await page.getByRole("link", { name: "Your space" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();

  await signIn(page);
  await expect(page.getByRole("article", { name: "Toki" })).toBeVisible();
  await page.getByRole("link", { name: "Your space" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(
    page.getByRole("button", { name: "Email me a code" }),
  ).toBeVisible();
  await page.reload();
  await signIn(page);
  await expect(page.getByText("Add your first place")).toBeVisible();
  expect(backend.requests).toContain("POST /rest/v1/rpc/trove_delete_account");
});

test("privacy and support open without an account", async ({ page }) => {
  await fakeSupabase(page);
  for (const name of ["Privacy", "Support"]) {
    await page.goto(`/${name.toLowerCase()}`);
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  }
});
