import {
  Bookmark,
  Check,
  Compass,
  ExternalLink,
  MapPin,
  Utensils,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useState, type ReactNode } from "react";
import { locality, localDate } from "./discovery";
import { PlaceRatings, RatingBreakdown } from "./Ratings";
import { type Place, type Run, type Review } from "./model";
import { licenseUrls, photoForPlace } from "./photos";
import { starterPlaces } from "./seeds";
import { diners, type Social } from "./social";
import { geographyForPlace } from "./geography";
import { isIOS } from "./target";

export type PlaceActions = {
  run: Run;
  busy: boolean;
  social?: Social;
  collect?: (id: string) => Promise<void>;
  // Supplied only by the iOS app, which reads live details from Apple Maps.
  ios?: {
    openMap: (places: Place[]) => void;
    directions: (place: Place) => string;
    details: (place: Place) => ReactNode;
  };
};

export function RestaurantPhoto({
  place,
  eager = false,
}: {
  place: Place;
  eager?: boolean;
}) {
  const photo = photoForPlace(place);
  const [failed, setFailed] = useState("");
  return photo && failed !== photo.src ? (
    <img
      className="restaurant-photo"
      src={photo.src}
      alt={place.name + " restaurant photo"}
      width="1000"
      height="700"
      loading={eager ? "eager" : "lazy"}
      onError={() => setFailed(photo.src)}
    />
  ) : (
    <div className="photo-fallback">
      <Utensils size={36} aria-hidden="true" />
    </div>
  );
}

export function SavePlace({
  place,
  collect,
  busy,
}: Pick<PlaceActions, "collect" | "busy"> & { place: Place }) {
  if (!collect || place.saved !== false)
    return (
      <span className="save-state">
        <Check size={14} />
        {place.status === "been" ? "Been there" : "Want to go"}
      </span>
    );
  return (
    <button
      className="save-small"
      disabled={busy}
      onClick={() => collect(place.id).catch(() => {})}
      aria-label={`Save ${place.name}`}
    >
      <Bookmark size={15} />
      Save
    </button>
  );
}

export function RestaurantCard({
  p,
  savedView,
  actions,
  index,
}: {
  p: Place;
  savedView: boolean;
  actions: PlaceActions;
  index: number;
}) {
  const area = locality(p).neighborhood || locality(p).city || p.location;
  return (
    <article className="restaurant-card" aria-label={p.name}>
      <Link
        className="card-photo-link"
        to={`/places/${p.id}`}
        aria-label={`Open ${p.name}`}
      >
        <RestaurantPhoto place={p} eager={index < 3} />
      </Link>
      <div className="card-inner">
        <div className="card-kicker">
          <span>{p.cuisine || "Restaurant"}</span>
          <SavePlace place={p} {...actions} />
        </div>
        <h3>
          <Link to={`/places/${p.id}`}>{p.name}</Link>
        </h3>
        <p className="address">
          <MapPin size={14} />
          {area}
        </p>
        <PlaceRatings place={p} social={actions.social} />
        {savedView && (
          <div className="saved-card-foot">
            {p.review?.text && <p>{p.review.text}</p>}
            <Link to={`/places/${p.id}/review`}>
              {p.review ? "Edit review" : "Write a review"}
            </Link>
            {!actions.collect && (
              <button
                disabled={actions.busy}
                onClick={() => {
                  if (confirm(`Delete ${p.name} and its review?`))
                    actions.run((l) => l.remove(p.id)).catch(() => {});
                }}
              >
                Delete place
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function ReviewContent({ review }: { review: Review }) {
  return (
    <div className="review-body">
      <RatingBreakdown reviews={[review]} label="Visit ratings" />
      {review.text && <p>{review.text}</p>}
      {review.best_time && (
        <p>
          <b>Best time to go</b> {review.best_time}
        </p>
      )}
      {review.tip && (
        <p>
          <b>Other tip</b> {review.tip}
        </p>
      )}
      {review.seating && (
        <p>
          <b>Seating tip</b> {review.seating}
        </p>
      )}
    </div>
  );
}
export function RestaurantDetail({
  places,
  actions,
  social,
}: {
  places: Place[];
  actions: PlaceActions;
  social?: Social;
}) {
  const { id } = useParams();
  const p = places.find((item) => item.id === id);
  if (!p)
    return (
      <div className="empty">
        <h1>Place unavailable</h1>
        <Link to="/">Explore restaurants</Link>
      </div>
    );
  const saved = p.saved !== false;
  const seed = isIOS
    ? undefined
    : starterPlaces().find((s) => s.seed_key === p.seed_key);
  const photo = photoForPlace(p);
  const geo = geographyForPlace(p);
  const reviews =
    social?.activity.filter((a) => a.kind === "review" && a.place.id === id) ??
    [];
  return (
    <section className="detail-page">
      <Link className="back-link" to="/">
        {actions.ios ? "My places" : "Explore restaurants"}
      </Link>
      <div className="detail-cover">
        <RestaurantPhoto place={p} eager />
      </div>
      <div className="detail-title">
        <div>
          <p className="eyebrow">
            {[p.cuisine, locality(p).neighborhood].filter(Boolean).join(" · ")}
          </p>
          <h1>{p.name}</h1>
          <p className="address">
            <MapPin size={16} />
            {p.location}
          </p>
        </div>
        <a
          className="secondary-link"
          href={
            actions.ios?.directions(p) ??
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + " " + p.location)}`
          }
          target="_blank"
          rel="noreferrer"
        >
          <Compass size={16} />
          Directions
        </a>
      </div>
      <PlaceRatings place={p} social={social} />
      <p className="metadata">
        Overall is the equal-weight average of rated dimensions. Unrated
        dimensions are skipped.
      </p>
      <div className="detail-columns">
        <div>
          <section className="detail-panel">
            <h2>Your place</h2>
            {saved ? (
              <>
                <div className="inline-actions">
                  <span className="save-state">
                    <Check size={15} />
                    {p.status === "been" ? "Been there" : "Want to go"}
                  </span>
                  <button
                    disabled={actions.busy}
                    onClick={() =>
                      actions
                        .run((l) =>
                          l.save(
                            {
                              ...p,
                              status: p.status === "been" ? "want" : "been",
                            },
                            p.id,
                          ),
                        )
                        .catch(() => {})
                    }
                  >
                    {p.status === "been" ? "Mark want to go" : "Mark been"}
                  </button>
                </div>
                <p className="metadata">Saved {localDate(p.created_at)}</p>
                {p.note && <p className="detail-note">{p.note}</p>}
                <div className="detail-tags">
                  {p.collections?.map((c) => (
                    <Link
                      key={c}
                      to={`/map?collection=${encodeURIComponent(c)}`}
                    >
                      {c}
                    </Link>
                  ))}
                  {p.tags.map((t) => (
                    <Link key={t} to={`/map?tag=${encodeURIComponent(t)}`}>
                      #{t}
                    </Link>
                  ))}
                </div>
                <div className="inline-actions">
                  <Link className="secondary-link" to={`/places/${id}/edit`}>
                    Edit place
                  </Link>
                  <button
                    className="text-button"
                    disabled={actions.busy}
                    onClick={() => {
                      if (
                        confirm(
                          actions.collect
                            ? "Remove this save, private note and collection memberships? Your review will stay."
                            : "Delete this place and its review?",
                        )
                      )
                        actions.run((l) => l.remove(p.id)).catch(() => {});
                    }}
                  >
                    {actions.collect ? "Remove from saved" : "Delete place"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  Keep this restaurant in your library to add a note or plan a
                  visit.
                </p>
                <SavePlace place={p} {...actions} />
              </>
            )}
          </section>
          <section className="detail-panel">
            <h2>Your review</h2>
            {p.review ? (
              <>
                <ReviewContent review={p.review} />
                <p className="metadata">
                  {p.review.friends
                    ? "Shared with demo friends"
                    : "Private review"}
                </p>
              </>
            ) : (
              <p>Record what stood out on your visit.</p>
            )}
            <div className="inline-actions">
              {(saved || p.review) && (
                <Link className="secondary-link" to={`/places/${id}/review`}>
                  {p.review ? "Edit review" : "Write a review"}
                </Link>
              )}
              {p.review && (
                <button
                  disabled={actions.busy}
                  onClick={() => {
                    if (confirm("Delete your review?"))
                      actions.run((l) => l.review(p.id, null)).catch(() => {});
                  }}
                >
                  Delete review
                </button>
              )}
            </div>
          </section>
          {social && (
            <section className="detail-panel">
              <h2>Friend ratings</h2>
              {reviews.length ? (
                <RatingBreakdown
                  label="Friends’ average"
                  reviews={reviews.map((a) => a.place.review!)}
                />
              ) : (
                <p>No friend ratings yet.</p>
              )}
            </section>
          )}
          {reviews.map((a) => (
            <section className="detail-panel" key={a.who}>
              <h2>
                {!isIOS && diners.find((d) => d.id === a.who)?.name}’s review
              </h2>
              <ReviewContent review={a.place.review!} />
            </section>
          ))}
        </div>
        <aside className="detail-panel source-panel">
          <h2>Restaurant details</h2>
          {actions.ios?.details(p)}
          <dl>
            <dt>City / region</dt>
            <dd>
              {[locality(p).city, locality(p).region]
                .filter(Boolean)
                .join(", ") || p.location}
            </dd>
            <dt>Source</dt>
            <dd>
              {seed ? (
                <>
                  <a href={seed.source_url} target="_blank" rel="noreferrer">
                    MICHELIN Guide <ExternalLink size={13} />
                  </a>
                  <p>{seed.recognition}</p>
                  <p>Verified {seed.verified_on}</p>
                </>
              ) : p.provider_place_id ? (
                "Matched in Apple Maps"
              ) : (
                "Manually added · Unverified"
              )}
            </dd>
            {p.source_url && p.source_url !== seed?.source_url && (
              <>
                <dt>Discovery link</dt>
                <dd>
                  <a href={p.source_url} target="_blank" rel="noreferrer">
                    Open saved source <ExternalLink size={13} />
                  </a>
                </dd>
              </>
            )}
            {photo && (
              <>
                <dt>Photography</dt>
                <dd>
                  <a href={photo.sourceUrl} target="_blank" rel="noreferrer">
                    Photo by {photo.creator} <ExternalLink size={13} />
                  </a>
                  <p>
                    <a
                      href={licenseUrls[photo.license]}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {photo.license}
                    </a>
                    , resized and cropped
                  </p>
                </dd>
              </>
            )}
            {geo && (
              <>
                <dt>Official website</dt>
                <dd>
                  <a href={geo.website} target="_blank" rel="noreferrer">
                    Visit {p.name} <ExternalLink size={13} />
                  </a>
                </dd>
                <dt>Map data</dt>
                <dd>
                  <a href="/maps/sources.json" target="_blank" rel="noreferrer">
                    DC GIS · Address {geo.marId}
                  </a>
                </dd>
              </>
            )}
            {!geo && !actions.ios && (
              <>
                <dt>Map location</dt>
                <dd>Coordinates unavailable</dd>
              </>
            )}
          </dl>
        </aside>
      </div>
    </section>
  );
}
