import {
  placeSchema,
  reviewSchema,
  type Library,
  type Place,
  type PlaceInput,
} from "./model";
import { starterPlaces } from "./seeds";
import {
  changeRelationship,
  diners,
  relationship,
  type Activity,
  type Connection,
  type Diner,
  type FriendAction,
  type Social,
} from "./social";

export const DEMO_KEY = "trove-demo-v1";
type State = {
  version: 2;
  active: Diner;
  shelves: Record<Diner, Place[]>;
  connections: Connection[];
};
export interface DemoLibrary extends Library {
  social(): Social;
  collect(id: string, input?: PlaceInput): Promise<void>;
  switchDiner(diner: Diner): Promise<void>;
  connect(other: Diner, action: FriendAction): Promise<void>;
}

function initialState(): State {
  const seeds = starterPlaces();
  const shared = (i: number) => ({
    ...seeds[i],
    friends: true,
    shared_at: seeds[i].created_at,
  });
  return {
    version: 2,
    active: "you",
    shelves: {
      you: [
        { ...seeds[0], collections: ["Dinner plans"] },
        { ...seeds[2], collections: ["Dinner plans", "Weekend list"] },
        { ...seeds[3], collections: ["Weekend list"] },
      ],
      mina: [shared(1), shared(6)],
      jo: [shared(4)],
      sam: [],
    },
    connections: [
      { from: "you", to: "mina", state: "friends" },
      { from: "jo", to: "you", state: "pending" },
    ],
  };
}

// Explicitly project shareable restaurant fields. Notes, capture URLs, tags and
// collections always belong to the diner who saved them.
function identity(place: Place): Place {
  const seed = starterPlaces().find(
    (p) => p.seed_key && p.seed_key === place.seed_key,
  );
  return {
    id: place.id,
    seed_key: place.seed_key,
    name: place.name,
    location: place.location,
    cuisine: place.cuisine,
    city: place.city,
    region: place.region,
    recognition: seed?.recognition ?? null,
    verified_on: seed?.verified_on ?? null,
    source_url: seed?.source_url ?? "",
    note: "",
    tags: [],
    review: null,
    status: "want",
    created_at: "",
    saved: false,
  };
}
function visibleActivity(state: State): Activity[] {
  const activity: Activity[] = [];
  for (const { id } of diners) {
    if (relationship(state.connections, state.active, id) !== "friends")
      continue;
    for (const p of state.shelves[id]) {
      if (p.friends && p.saved !== false)
        activity.push({
          who: id,
          place: identity(p),
          kind: "save",
          at: p.shared_at ?? p.created_at,
        });
      if (p.review?.friends)
        activity.push({
          who: id,
          place: { ...identity(p), review: p.review },
          kind: "review",
          at: p.reviewed_at ?? p.created_at,
        });
    }
  }
  return activity.sort((a, b) => b.at.localeCompare(a.at));
}
export function demoLibrary(storage: Storage): DemoLibrary {
  const read = (): State => {
    const raw = storage.getItem(DEMO_KEY);
    if (!raw) return initialState();
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const state = initialState();
        state.shelves.you = parsed;
        return state;
      }
      if (
        parsed?.version === 2 &&
        diners.some((d) => d.id === parsed.active) &&
        diners.every((d) => Array.isArray(parsed.shelves?.[d.id])) &&
        Array.isArray(parsed.connections)
      )
        return parsed;
    } catch {
      /* Show the recoverable error below. */
    }
    throw Error(
      "Demo data could not be read. Reset the demo to restore the starter list.",
    );
  };
  const write = (state: State) =>
    storage.setItem(DEMO_KEY, JSON.stringify(state));
  const change = (edit: (rows: Place[], state: State) => Place[]) => {
    const state = read();
    state.shelves[state.active] = edit(state.shelves[state.active], state);
    write(state);
  };
  const now = () => new Date().toISOString();
  return {
    async list() {
      const state = read();
      return state.shelves[state.active];
    },
    social() {
      const state = read();
      return {
        active: state.active,
        blockedByMe: state.connections
          .filter((e) => e.from === state.active && e.state === "blocked")
          .map((e) => e.to),
        activity: visibleActivity(state),
        relationships: Object.fromEntries(
          diners.map((d) => [
            d.id,
            relationship(state.connections, state.active, d.id),
          ]),
        ),
      };
    },
    async switchDiner(active) {
      write({ ...read(), active });
    },
    async connect(other, action) {
      const state = read();
      write({
        ...state,
        connections: changeRelationship(
          state.connections,
          state.active,
          other,
          action,
        ),
      });
    },
    async collect(id, input) {
      const edits = input ? placeSchema.parse(input) : undefined;
      change((rows, state) => {
        const existing = rows.find((p) => p.id === id);
        if (existing && existing.saved !== false && !edits) return rows;
        const p =
          existing ??
          starterPlaces().find((p) => p.id === id) ??
          visibleActivity(state).find((a) => a.place.id === id)?.place;
        if (!p) throw Error("This place is no longer available.");
        return [
          {
            ...(existing?.saved !== false && existing ? existing : identity(p)),
            ...edits,
            name: p.name,
            cuisine: p.cuisine,
            location: p.location,
            shared_at:
              edits?.friends && !existing?.friends
                ? now()
                : existing?.shared_at,
            review: existing?.review ?? null,
            reviewed_at: existing?.reviewed_at,
            created_at:
              existing && existing.saved !== false
                ? existing.created_at
                : now(),
            saved: true,
          },
          ...rows.filter((r) => r.id !== id),
        ];
      });
    },
    async save(input, id) {
      const data = placeSchema.parse(input);
      change((rows) => {
        if (id) {
          if (!rows.some((p) => p.id === id))
            throw Error("Place no longer exists.");
          return rows.map((p) =>
            p.id === id
              ? {
                  ...p,
                  ...data,
                  shared_at: data.friends && !p.friends ? now() : p.shared_at,
                }
              : p,
          );
        }
        return [
          {
            ...data,
            id: crypto.randomUUID(),
            seed_key: null,
            created_at: now(),
            review: null,
            recognition: null,
            verified_on: null,
          },
          ...rows,
        ];
      });
    },
    async remove(id) {
      change((rows) =>
        rows.flatMap((p) =>
          p.id !== id
            ? [p]
            : p.review
              ? [
                  {
                    ...identity(p),
                    review: p.review,
                    reviewed_at: p.reviewed_at,
                  },
                ]
              : [],
        ),
      );
    },
    async review(id, input) {
      const review = input ? reviewSchema.parse(input) : null;
      change((rows) => {
        if (!rows.some((p) => p.id === id))
          throw Error("Place no longer exists.");
        return rows.flatMap((p) => {
          if (p.id !== id) return [p];
          if (!review && p.saved === false) return [];
          return [
            {
              ...p,
              review,
              reviewed_at: review
                ? review.friends && !p.review?.friends
                  ? now()
                  : (p.reviewed_at ?? now())
                : undefined,
              status: review && !p.review ? "been" : p.status,
            },
          ];
        });
      });
    },
    async seed() {
      change((rows) => [
        ...rows,
        ...starterPlaces().filter(
          (p) => !rows.some((r) => r.seed_key === p.seed_key),
        ),
      ]);
    },
    async reset() {
      write(initialState());
    },
  };
}
