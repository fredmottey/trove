import type { Place } from "./model";

export const diners = [
  { id: "you", name: "Alex", handle: "alexdc" },
  { id: "mina", name: "Mina", handle: "minaeats" },
  { id: "jo", name: "Jo", handle: "joindc" },
  { id: "sam", name: "Sam", handle: "samsupper" },
] as const;
export type Diner = (typeof diners)[number]["id"];
export type Relationship =
  "friends" | "incoming" | "outgoing" | "none" | "blocked";
export type Connection = {
  from: Diner;
  to: Diner;
  state: "pending" | "friends" | "blocked";
};
export type FriendAction =
  "request" | "accept" | "remove" | "block" | "unblock";
export type Activity = {
  who: Diner;
  place: Place;
  kind: "save" | "review";
  at: string;
};
export type Social = {
  active: Diner;
  blockedByMe: Diner[];
  relationships: Partial<Record<Diner, Relationship>>;
  activity: Activity[];
};
export function relationship(
  edges: Connection[],
  active: Diner,
  other: Diner,
): Relationship {
  const edge = edges.find(
    (e) =>
      (e.from === active && e.to === other) ||
      (e.to === active && e.from === other),
  );
  if (!edge) return "none";
  if (edge.state !== "pending") return edge.state;
  return edge.from === active ? "outgoing" : "incoming";
}

export function changeRelationship(
  edges: Connection[],
  active: Diner,
  other: Diner,
  action: FriendAction,
) {
  if (active === other) throw Error("Choose another diner.");
  const prior = relationship(edges, active, other);
  const next = edges.filter(
    (e) => !([e.from, e.to].includes(active) && [e.from, e.to].includes(other)),
  );
  if (action === "block" && prior !== "blocked")
    return [
      ...next,
      { from: active, to: other, state: "blocked" } as Connection,
    ];
  if (
    action === "unblock" &&
    edges.some(
      (e) => e.from === active && e.to === other && e.state === "blocked",
    )
  )
    return next;
  if (action === "remove" && prior !== "blocked") return next;
  if (action === "request" && prior === "none")
    return [
      ...next,
      { from: active, to: other, state: "pending" } as Connection,
    ];
  if (action === "accept" && prior === "incoming")
    return [
      ...next,
      { from: active, to: other, state: "friends" } as Connection,
    ];
  throw Error("This connection has changed.");
}
