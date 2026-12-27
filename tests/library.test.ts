// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demoLibrary } from "../src/trove/demo";
import { filterPlaces } from "../src/trove/discovery";
import { reviewSchema } from "../src/trove/model";
import { starterPlaces } from "../src/trove/seeds";
beforeEach(() => localStorage.clear());
describe("library rules", () => {
  it("combines filters and keeps Michelin recognition separate from ratings", () => {
    const seeds = starterPlaces();
    expect(seeds).toHaveLength(12);
    expect(
      seeds.every(
        (p) =>
          p.review === null &&
          p.status === "want" &&
          p.source_url.startsWith("https://guide.michelin.com/"),
      ),
    ).toBe(true);
    expect(
      filterPlaces(seeds, {
        search: "dc",
        cuisine: "Japanese",
        status: "want",
        tag: "starter",
      }),
    ).toHaveLength(2);
  });
  it("requires at least one valid review dimension", () => {
    const empty = {
      text: "",
      food: null,
      ambiance: null,
      service: null,
      vibe: null,
    };
    expect(reviewSchema.safeParse(empty).success).toBe(false);
    expect(reviewSchema.safeParse({ ...empty, food: 6 }).success).toBe(false);
    expect(reviewSchema.safeParse({ ...empty, food: 5 }).success).toBe(true);
  });
  it("persists writes, imports seeds idempotently, and resets", async () => {
    const lib = demoLibrary(localStorage);
    await lib.save({
      name: "My spot",
      location: "DC",
      cuisine: "Italian",
      tags: [],
      note: "Try it",
      source_url: "",
      status: "want",
    });
    const places = await demoLibrary(localStorage).list();
    expect(places).toHaveLength(4);
    const mine = places.find((p) => p.name === "My spot")!;
    await lib.review(mine.id, {
      text: "Nice",
      food: 4,
      ambiance: null,
      service: null,
      vibe: null,
    });
    expect((await lib.list()).find((p) => p.id === mine.id).status).toBe(
      "been",
    );
    await lib.review(mine.id, null);
    expect((await lib.list()).find((p) => p.id === mine.id).review).toBeNull();
    await lib.seed();
    await lib.seed();
    expect(await lib.list()).toHaveLength(13);
    await lib.reset!();
    expect(await lib.list()).toHaveLength(3);
  });
});

it("keeps form input when persistence fails", async () => {
  const { createElement } = await import("react");
  const { render, screen, fireEvent, waitFor, cleanup } =
    await import("@testing-library/react");
  const { MemoryRouter } = await import("react-router-dom");
  const { QueryClient, QueryClientProvider } =
    await import("@tanstack/react-query");
  const { default: Trove } = await import("../src/trove/Trove");
  const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("Storage full");
  });
  try {
    render(
      createElement(
        QueryClientProvider,
        {
          client: new QueryClient({
            defaultOptions: { queries: { retry: false } },
          }),
        },
        createElement(
          MemoryRouter,
          { initialEntries: ["/add-review"] },
          createElement(Trove),
        ),
      ),
    );
    const name = await screen.findByLabelText("Restaurant name");
    fireEvent.change(name, { target: { value: "Keep my discovery" } });
    fireEvent.click(
      screen.getByRole("button", { name: "Save place", exact: true }),
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("alert")
          .some((e) => e.textContent.includes("Storage full")),
      ).toBe(true),
    );
    expect((name as HTMLInputElement).value).toBe("Keep my discovery");
  } finally {
    cleanup();
    spy.mockRestore();
  }
});

it("maps the API one-to-one review relation", async () => {
  const { mapPrivatePlace } = await import("../src/trove/supabase");
  const review = {
    text: "Good",
    food: 5,
    ambiance: null,
    service: null,
    vibe: null,
  };
  const { review: unused, ...row } = starterPlaces()[0];
  expect(mapPrivatePlace({ ...row, trove_reviews: review }).review).toEqual(
    review,
  );
  expect(mapPrivatePlace({ ...row, trove_reviews: null }).review).toBeNull();
});

describe("public demo discovery and privacy", () => {
  it("preserves older browser saves, notes, reviews and save dates", async () => {
    const old = {
      ...starterPlaces()[3],
      note: "Keep this",
      created_at: "2025-09-01T16:00:00Z",
    };
    localStorage.setItem("trove-demo-v1", JSON.stringify([old]));
    const lib = demoLibrary(localStorage);
    await lib.collect(old.id);
    await lib.collect("dc-1");
    await lib.collect("dc-1");
    expect(await lib.list()).toHaveLength(2);
    expect((await lib.list()).find((p) => p.id === old.id)).toEqual(old);
  });

  it("uses inclusive cuisine and local calendar boundaries in a combined query", async () => {
    const { emptyFilters, localDate } = await import("../src/trove/discovery");
    const seeds = starterPlaces();
    const date = localDate(seeds[6].created_at);
    const group = filterPlaces(seeds, { ...emptyFilters, cuisine: "ASIAN" });
    expect(group.map((p) => p.cuisine)).toEqual(
      expect.arrayContaining(["Asian", "Chinese", "Japanese"]),
    );
    expect(
      filterPlaces(seeds, {
        ...emptyFilters,
        search: "queens",
        city: "Washington",
        region: "DC",
        neighborhood: "Columbia Heights",
        cuisine: "Asian",
        from: date,
        until: date,
      }),
    ).toEqual([seeds[6]]);
    expect(
      filterPlaces([{ ...seeds[6], saved: false }], {
        ...emptyFilters,
        from: date,
      }),
    ).toHaveLength(0);
  });

  it("keeps review and collection state independent and strips private fields from friend activity", async () => {
    const lib = demoLibrary(localStorage);
    await lib.save({
      name: "My cafe",
      location: "Test city",
      cuisine: "Japanese",
      city: "Test city",
      region: "NE",
      status: "want",
      tags: ["secret tag"],
      collections: ["My private list"],
      friends: true,
      note: "secret note",
      source_url: "https://example.com/private",
    });
    const cafe = (await lib.list())[0];
    const review = {
      food: 5,
      ambiance: null,
      service: null,
      vibe: null,
      text: "My visit",
      best_time: "Before lunch",
      seating: "At the window",
      friends: true,
    };
    await lib.review(cafe.id, review);
    await lib.save({ ...cafe, status: "want" }, cafe.id);
    await lib.review(cafe.id, { ...review, food: 4 });
    expect((await lib.list())[0].status).toBe("want");
    await lib.switchDiner("mina");
    const feed = lib.social().activity.filter((a) => a.place.id === cafe.id);
    expect(feed).toHaveLength(2);
    for (const a of feed) {
      expect(a.place.note).toBe("");
      expect(a.place.source_url).toBe("");
      expect(a.place.tags).toEqual([]);
      expect(a.place.collections).toBeUndefined();
    }
    await lib.collect(cafe.id);
    expect((await lib.list())[0].review).toBeNull();
    await lib.switchDiner("you");
    await lib.remove(cafe.id);
    const remaining = (await lib.list()).find((p) => p.id === cafe.id)!;
    expect(remaining.saved).toBe(false);
    expect(remaining.review?.seating).toBe("At the window");
    await lib.switchDiner("mina");
    expect(
      lib
        .social()
        .activity.filter((a) => a.place.id === cafe.id)
        .map((a) => a.kind),
    ).toEqual(["review"]);
    await lib.connect("you", "block");
    expect(lib.social().activity).toEqual([]);
    await lib.switchDiner("you");
    await expect(lib.connect("mina", "unblock")).rejects.toThrow();
    expect(lib.social().activity).toEqual([]);
  });

  it("requires reciprocal acceptance and revokes private reviews and manual detail access", async () => {
    const { catalog } = await import("../src/trove/discovery");
    const lib = demoLibrary(localStorage);
    await lib.save({
      name: "Corner counter",
      cuisine: "",
      location: "Somewhere",
      tags: [],
      note: "",
      source_url: "",
      status: "want",
    });
    const manual = (await lib.list())[0];
    const review = {
      food: 3,
      service: null,
      vibe: null,
      ambiance: null,
      text: "My lunch",
      friends: true,
    };
    await lib.review(manual.id, review);
    await lib.connect("sam", "request");
    await lib.switchDiner("sam");
    expect(
      catalog(await lib.list(), lib.social()).find((p) => p.id === manual.id),
    ).toBeUndefined();
    await lib.connect("you", "accept");
    expect(lib.social().activity[0].place.review?.text).toBe("My lunch");
    await lib.switchDiner("you");
    await lib.review(manual.id, { ...review, friends: false });
    await lib.switchDiner("sam");
    expect(lib.social().activity).toHaveLength(0);
    expect(
      catalog(await lib.list(), lib.social()).find((p) => p.id === manual.id),
    ).toBeUndefined();
  });
});
