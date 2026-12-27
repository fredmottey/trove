import { expect, test } from "@playwright/test";

test("browse by cuisine, inspect map and source, and choose a suggestion", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("combobox", { name: "Cuisine", exact: true })
    .selectOption("Asian");
  const cards = page.getByRole("article");
  await expect(cards.filter({ hasText: "Queen’s English" })).toHaveCount(1);
  await expect(cards.filter({ hasText: "Toki Underground" })).toHaveCount(1);
  await expect(cards.filter({ hasText: "The Red Hen" })).toHaveCount(0);
  await page.getByRole("button", { name: "Map", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Select .* on map/ }),
  ).toHaveCount(6);
  await page.getByRole("button", { name: /^\d+ Queen’s English$/ }).click();
  await page.getByRole("link", { name: "Restaurant details" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Queen’s English",
  );
  await expect(
    page.getByRole("link", { name: "MICHELIN Guide", exact: true }),
  ).toHaveAttribute("href", /guide.michelin.com/);
  await expect(
    page.getByRole("link", { name: "Visit Queen’s English" }),
  ).toHaveAttribute("href", /queensenglishdc.com/);
  await page.goto("/");
  await page.getByRole("link", { name: "Suggest for me" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Japanese", exact: true }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Petworth" }).click();
  await page.getByRole("button", { name: "Find a table" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Menya Hosaki",
  );
  await page.getByRole("button", { name: "Save Menya Hosaki" }).click();
  await expect(page.getByText("Want to go", { exact: true })).toBeVisible();
});

test("friend save, private collections, review visibility and request lifecycle", async ({
  page,
}) => {
  await page.goto("/friends");
  const feed = page.getByRole("article").filter({ hasText: "Lapis" });
  await feed.getByRole("button", { name: "Save Lapis" }).click();
  await feed.getByRole("link", { name: /Lapis/ }).click();
  await page.getByRole("link", { name: "Edit place", exact: true }).click();
  await page
    .getByLabel("Collections, separated by commas")
    .fill("Friday dinner, With friends");
  await page.getByLabel("Tags, separated by commas").fill("dinner");
  await page.getByLabel("Private note").fill("Ask Mina about the menu.");
  await page.getByRole("button", { name: "Save place", exact: true }).click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Collection", exact: true })
    .selectOption("Friday dinner");
  await page.getByLabel("Tag", { exact: true }).fill("dinner");
  const localDay = await page.evaluate(() => {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  });
  await page.getByLabel("Saved from").fill(localDay);
  await page.getByLabel("Saved through").fill(localDay);
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("link", { name: "Write a review" }).click();
  await page.getByLabel("Food", { exact: true }).selectOption("4");
  await page.getByLabel("Your review").fill("Dinner with friends.");
  await page.getByLabel("Seating tip").fill("I liked the window table.");
  await page.getByLabel("Review visibility").selectOption("friends");
  await page.getByRole("button", { name: "Save review" }).click();
  await expect(page).toHaveURL(/\/map$/);
  await page.goto("/friends");
  const jo = page.locator(".person").filter({ hasText: "@joindc" });
  await jo.getByRole("button", { name: "Accept" }).click();
  await expect(
    page.getByRole("article").filter({ hasText: "Maketto" }),
  ).toHaveCount(1);
  await page
    .getByRole("combobox", { name: "Demo diner", exact: true })
    .selectOption("jo");
  await page.getByRole("link", { name: "Read review and tips" }).click();
  await expect(
    page.getByText("I liked the window table.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("Ask Mina about the menu.")).toHaveCount(0);
  await expect(page.getByText("Friday dinner", { exact: true })).toHaveCount(0);
  await page.goto("/friends");
  await page
    .locator(".person")
    .filter({ hasText: "@alexdc" })
    .getByRole("button", { name: "Unfriend" })
    .click();
  await expect(
    page.getByRole("link", { name: "Read review and tips" }),
  ).toHaveCount(0);
  await page.goto("/places/dc-1");
  await expect(
    page.getByText("I liked the window table.", { exact: false }),
  ).toHaveCount(0);
});

test("match a captured branch without duplicating it and retain the private discovery source", async ({
  page,
}) => {
  await page.goto("/add-review");
  await page.getByLabel("Source link").fill("https://example.org/my-discovery");
  await page.getByLabel("Restaurant name").fill("Queen");
  await page.getByRole("button", { name: /Queen’s English · 3410/ }).click();
  await page.getByLabel("Private note").fill("Save for Saturday.");
  await page.getByRole("button", { name: "Save place", exact: true }).click();
  await page
    .getByRole("link", { name: "Queen’s English", exact: true })
    .click();
  await expect(page).toHaveURL(/\/places\/dc-6$/);
  await expect(page.getByText("Save for Saturday.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open saved source" }),
  ).toHaveAttribute("href", "https://example.org/my-discovery");
  await expect(
    page.getByRole("link", { name: "MICHELIN Guide", exact: true }),
  ).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("article")).toHaveCount(12);
});

test("restaurant photos carry their credit and license", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Daru", exact: true }).first().click();
  await expect(
    page.getByRole("img", { name: "Daru restaurant photo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Photo by Dclemens1971" }),
  ).toHaveAttribute("href", /commons\.wikimedia\.org/);
  await expect(page.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/",
  );
});
