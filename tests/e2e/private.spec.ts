import { test, expect } from "@playwright/test";
test("invited member has durable private places", async ({ page }) => {
  test.skip(
    !process.env.TROVE_TEST_EMAIL,
    "Requires disposable local Supabase credentials.",
  );
  await page.goto("/profile");
  await page.getByRole("button", { name: "Use a password instead" }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill(process.env.TROVE_TEST_EMAIL!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.TROVE_TEST_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByText(
      "Your private library · Only you can see your places and reviews.",
    ),
  ).toBeVisible();
  await page.goto("/add-review");
  await page.getByLabel("Restaurant name").fill("Private CI place");
  await page.getByRole("button", { name: "Save place", exact: true }).click();
  // Saving is a network round trip here (unlike the demo), and the app only
  // navigates once it completes; reloading earlier aborts the save response.
  await expect(page).toHaveURL(/\/map$/);
  await page.reload();
  const card = page.getByRole("article", {
    name: "Private CI place",
    exact: true,
  });
  await expect(card).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Delete place" }).click();
  await expect(card).toHaveCount(0);
});

// Real sign-up against local Supabase. The code is read from Mailpit, the local
// inbox that `supabase start` provides.
test("a new person signs up by code and deletes the account", async ({
  page,
  request,
}, info) => {
  test.skip(
    !process.env.TROVE_TEST_EMAIL,
    "Requires disposable local Supabase credentials.",
  );
  const email = `new-${info.project.name}-${Date.now()}@example.test`;
  await page.goto("/profile");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  const inbox = "http://127.0.0.1:54324/api/v1";
  let code = "";
  await expect
    .poll(async () => {
      const found = await request.get(
        `${inbox}/search?query=${encodeURIComponent(`to:${email}`)}`,
      );
      const id = (await found.json()).messages?.[0]?.ID;
      if (!id) return "";
      const mail = await (await request.get(`${inbox}/message/${id}`)).json();
      code = /\b\d{6}\b/.exec(mail.Text)?.[0] ?? "";
      return code;
    })
    .not.toBe("");
  await page.getByLabel("Code from your email").fill(code);
  await page.getByRole("button", { name: "Confirm code" }).click();
  await expect(page.getByText("Signed in", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Delete permanently" }).click();
  await expect(
    page.getByRole("button", { name: "Email me a code" }),
  ).toBeVisible();
});
