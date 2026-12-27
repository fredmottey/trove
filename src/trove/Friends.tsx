import { useState } from "react";
import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { diners, type Diner, type FriendAction, type Social } from "./social";
import { localDate } from "./discovery";
import type { Place } from "./model";
import { RestaurantPhoto, SavePlace, type PlaceActions } from "./Restaurant";

export function Friends({
  social,
  places,
  actions,
  connect,
  switchDiner,
}: {
  social: Social;
  places: Place[];
  actions: PlaceActions;
  connect: (id: Diner, action: FriendAction) => Promise<void>;
  switchDiner: (id: Diner) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const active = diners.find((d) => d.id === social.active)!;
  return (
    <section className="friends-page">
      <header className="shelf-heading">
        <p className="eyebrow">
          <Users size={16} />
          Demo circle
        </p>
        <h1>At your friends’ tables.</h1>
        <p>Restaurant saves and reviews shared with {active.name}.</p>
      </header>
      <div className="social-columns">
        <section>
          <h2>Friend activity</h2>
          {social.activity.length === 0 && (
            <p className="detail-panel">
              Your friends’ shared saves and reviews will appear here.
            </p>
          )}
          {social.activity.map((a) => {
            const p = places.find((r) => r.id === a.place.id) ?? a.place;
            const who = diners.find((d) => d.id === a.who)!;
            return (
              <article className="feed-item" key={a.who + a.kind + p.id}>
                <div className="byline">
                  <span className={"avatar avatar-" + who.id}>
                    {who.name[0]}
                  </span>
                  <div>
                    <strong>{who.name}</strong> shared a {a.kind}
                    <small>{localDate(a.at)}</small>
                  </div>
                </div>
                <Link className="feed-place" to={`/places/${p.id}`}>
                  <RestaurantPhoto place={p} />
                  <span>
                    <small>{p.cuisine}</small>
                    <strong>{p.name}</strong>
                    <small>{p.location}</small>
                  </span>
                </Link>
                {a.kind === "review" && (
                  <div className="feed-review">
                    {a.place.review?.text && <p>{a.place.review.text}</p>}
                    <Link to={`/places/${p.id}`}>Read review and tips</Link>
                  </div>
                )}
                <SavePlace place={p} {...actions} />
              </article>
            );
          })}
        </section>
        <div>
          <section className="detail-panel">
            <h2>Your circle</h2>
            <label>
              Find a demo diner
              <input
                type="search"
                placeholder="Name or @username"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            {diners
              .filter(
                (d) =>
                  d.id !== active.id &&
                  (d.name + " @" + d.handle)
                    .toLowerCase()
                    .includes(search.toLowerCase().trim()),
              )
              .map((d) => {
                const state = social.relationships[d.id];
                const button = (label: string, action: FriendAction) => (
                  <button
                    disabled={actions.busy}
                    onClick={() => connect(d.id, action).catch(() => {})}
                  >
                    {label}
                  </button>
                );
                return (
                  <div className="person" key={d.id}>
                    <div className="byline">
                      <span className={"avatar avatar-" + d.id}>
                        {d.name[0]}
                      </span>
                      <div>
                        <strong>{d.name}</strong>
                        <small>
                          @{d.handle} ·{" "}
                          {state === "none"
                            ? "Demo diner"
                            : state === "incoming"
                              ? "Wants to connect"
                              : state === "outgoing"
                                ? "Request sent"
                                : state === "friends"
                                  ? "Friends"
                                  : "Blocked"}
                        </small>
                      </div>
                    </div>
                    <div className="person-actions">
                      {state === "none" && button("Send request", "request")}
                      {state === "incoming" && (
                        <>
                          {button("Accept", "accept")}
                          {button("Decline", "remove")}
                        </>
                      )}
                      {state === "outgoing" &&
                        button("Cancel request", "remove")}
                      {state === "friends" && button("Unfriend", "remove")}
                      {state !== "blocked" && button("Block", "block")}
                      {social.blockedByMe.includes(d.id) &&
                        button("Unblock", "unblock")}
                    </div>
                  </div>
                );
              })}
          </section>
          <section className="detail-panel persona-panel">
            <h2>Try another perspective</h2>
            <p>
              These sample diners live in this browser. Switch seats to accept a
              request or see what a friend shared.
            </p>
            <label>
              Demo diner
              <select
                value={active.id}
                disabled={actions.busy}
                onChange={(e) =>
                  switchDiner(e.target.value as Diner).catch(() => {})
                }
              >
                {diners.map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.name} (@{d.handle})
                  </option>
                ))}
              </select>
            </label>
          </section>
        </div>
      </div>
    </section>
  );
}
