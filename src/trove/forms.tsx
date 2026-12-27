import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { DemoLibrary } from "./demo";
import { normalize } from "./discovery";
import {
  dimensions,
  placeSchema,
  ratingNames,
  reviewSchema,
  type Place,
  type PlaceInput,
  type Review,
  type Run,
} from "./model";
import { message } from "./message";
import { RatingBreakdown } from "./Ratings";

const blank: PlaceInput = {
  name: "",
  location: "Washington, DC",
  cuisine: "",
  tags: [],
  note: "",
  source_url: "",
  status: "want",
};
const blankReview: Review = {
  text: "",
  food: null,
  ambiance: null,
  service: null,
  vibe: null,
};
export function EditPlace({
  places,
  run,
  demo,
}: {
  places: Place[];
  run: Run;
  demo: boolean;
}) {
  const { id } = useParams();
  const place = places.find((p) => p.id === id);
  return place ? (
    <PlaceForm
      key={place.id}
      place={place}
      places={places}
      run={run}
      demo={demo}
    />
  ) : (
    <p>
      Place not found. <Link to="/">Back to library</Link>
    </p>
  );
}
export function PlaceForm({
  place,
  run,
  places,
  demo,
}: {
  place?: Place;
  run: Run;
  places: Place[];
  demo: boolean;
}) {
  const [value, setValue] = useState<PlaceInput>(place ?? blank);
  const [collections, setCollections] = useState(
    place?.collections?.join(", ") ?? "",
  );
  const [match, setMatch] = useState<Place>();
  const suggestions =
    !place && demo && !match && normalize(value.name).length > 1
      ? places
          .filter((p) => normalize(p.name).includes(normalize(value.name)))
          .slice(0, 5)
      : [];
  const collectionNames = Array.from(
    new Set(places.flatMap((p) => p.collections ?? [])),
  );
  const [tags, setTags] = useState(place?.tags.join(", ") ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const update = (key: keyof PlaceInput, val: string) =>
    setValue((v) => ({ ...v, [key]: val }));
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const input = placeSchema.parse({
        ...value,
        ...(demo
          ? {
              collections: Array.from(
                new Map(
                  collections
                    .split(",")
                    .map((c) => c.trim())
                    .filter(Boolean)
                    .map((c) => [c.toLowerCase(), c]),
                ).values(),
              ),
            }
          : {}),
        tags: [
          ...new Set(
            tags
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ],
      });
      await run((l) =>
        match
          ? (l as DemoLibrary).collect(match.id, input)
          : l.save(input, place?.id),
      );
      navigate("/map");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="editor">
      <p className="eyebrow">Personal library</p>
      <h1>{place ? "Edit your place" : "Save a discovery."}</h1>
      <p>Found it on Instagram? Keep the link and add the details here.</p>
      {suggestions.length > 0 && (
        <section className="match-panel">
          <h2>Match a restaurant</h2>
          <p>
            Choose the branch you found, or keep entering a new place below.
          </p>
          {suggestions.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setMatch(p);
                setValue({
                  ...p,
                  source_url: value.source_url || p.source_url,
                  note: [p.note, value.note].filter(Boolean).join("\n"),
                  status: value.status === "been" ? "been" : p.status,
                });
                setTags([...(p.tags ?? []), tags].filter(Boolean).join(", "));
                setCollections(
                  [...(p.collections ?? []), collections]
                    .filter(Boolean)
                    .join(", "),
                );
              }}
            >
              {p.name} · {p.location}
            </button>
          ))}
        </section>
      )}
      {match && (
        <p className="match-panel">
          Matched {match.name} · {match.location}{" "}
          <button
            type="button"
            onClick={() => {
              setMatch(undefined);
              setValue(blank);
              setTags("");
              setCollections("");
            }}
          >
            Choose a different place
          </button>
        </p>
      )}
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>
            Restaurant name
            <input
              required
              maxLength={150}
              readOnly={!!match || (demo && !!place?.seed_key)}
              value={value.name}
              onChange={(e) => update("name", e.target.value)}
            />
          </label>
          <label>
            Location
            <input
              required
              maxLength={300}
              readOnly={!!match || (demo && !!place?.seed_key)}
              value={value.location}
              onChange={(e) => update("location", e.target.value)}
            />
          </label>
          <label>
            Cuisine
            <input
              maxLength={80}
              readOnly={!!match || (demo && !!place?.seed_key)}
              value={value.cuisine}
              onChange={(e) => update("cuisine", e.target.value)}
            />
          </label>
          <label>
            Status
            <select
              value={value.status}
              onChange={(e) => update("status", e.target.value)}
            >
              <option value="want">Want to go</option>
              <option value="been">Been there</option>
            </select>
          </label>
        </div>
        {demo && !place?.seed_key && !match?.seed_key && (
          <div className="form-grid">
            <label>
              City
              <input
                maxLength={100}
                placeholder="Washington"
                value={value.city ?? ""}
                onChange={(e) => update("city", e.target.value)}
              />
            </label>
            <label>
              Region or state
              <input
                maxLength={100}
                placeholder="DC"
                value={value.region ?? ""}
                onChange={(e) => update("region", e.target.value)}
              />
            </label>
          </div>
        )}
        <label>
          Source link (optional)
          <input
            type="url"
            placeholder="https://www.instagram.com/…"
            value={value.source_url}
            onChange={(e) => update("source_url", e.target.value)}
          />
        </label>
        <label>
          Tags, separated by commas
          <input value={tags} onChange={(e) => setTags(e.target.value)} />
        </label>
        {demo && (
          <>
            <label>
              Collections, separated by commas
              <input
                maxLength={1200}
                value={collections}
                onChange={(e) => setCollections(e.target.value)}
                placeholder="Date night, Weekend brunch"
              />
            </label>
            {collectionNames.length > 0 && (
              <div className="collection-options">
                {collectionNames.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      const list = collections
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean);
                      setCollections(
                        (list.includes(c)
                          ? list.filter((t) => t !== c)
                          : [...list, c]
                        ).join(", "),
                      );
                    }}
                    aria-pressed={collections
                      .split(",")
                      .map((t) => t.trim())
                      .includes(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
            <label>
              Save visibility
              <select
                value={value.friends ? "friends" : "private"}
                onChange={(e) =>
                  setValue({ ...value, friends: e.target.value === "friends" })
                }
              >
                <option value="private">Private</option>
                <option value="friends">Demo friends</option>
              </select>
            </label>
          </>
        )}
        <label>
          Private note
          <textarea
            maxLength={3000}
            value={value.note}
            onChange={(e) => update("note", e.target.value)}
            placeholder="The dish you want to try, who to bring…"
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save place"}
          </button>
          <Link to="/map">Cancel</Link>
        </div>
      </form>
    </section>
  );
}
export function ReviewForm({
  places,
  run,
  demo,
}: {
  places: Place[];
  run: Run;
  demo: boolean;
}) {
  const { id } = useParams();
  const place = places.find((p) => p.id === id);
  const [value, setValue] = useState<Review>(place?.review ?? blankReview);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  if (!place)
    return (
      <p>
        Place not found. <Link to="/">Back to library</Link>
      </p>
    );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await run((l) => l.review(id!, reviewSchema.parse(value)));
      navigate("/map");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="editor">
      <p className="eyebrow">FOR YOUR NEXT VISIT</p>
      <h1>Review {place.name}</h1>
      <p>
        Your own experience, dimension by dimension. Leave anything you didn’t
        rate blank.
      </p>
      <form onSubmit={submit}>
        <div className="form-grid">
          {dimensions.map((d) => (
            <label className="capitalize" key={d}>
              {ratingNames[d]}
              <select
                aria-label={ratingNames[d]}
                value={value[d] ?? ""}
                onChange={(e) =>
                  setValue((v) => ({
                    ...v,
                    [d]: e.target.value ? Number(e.target.value) : null,
                  }))
                }
              >
                <option value="">Not rated</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option value={n} key={n}>
                    {n} —{" "}
                    {["Poor", "Fair", "Good", "Great", "Excellent"][n - 1]}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <RatingBreakdown reviews={[value]} label="Your review preview" />
        <label>
          Your review
          <textarea
            maxLength={3000}
            value={value.text}
            onChange={(e) => setValue((v) => ({ ...v, text: e.target.value }))}
          />
        </label>
        {demo && (
          <>
            <div className="form-grid">
              <label>
                Best time to go
                <input
                  maxLength={500}
                  placeholder="When would you go back?"
                  value={value.best_time ?? ""}
                  onChange={(e) =>
                    setValue({ ...value, best_time: e.target.value })
                  }
                />
              </label>
              <label>
                Seating tip
                <input
                  maxLength={500}
                  placeholder="Counter, patio, or a quiet corner?"
                  value={value.seating ?? ""}
                  onChange={(e) =>
                    setValue({ ...value, seating: e.target.value })
                  }
                />
              </label>
            </div>
            <label>
              Other tip
              <input
                maxLength={500}
                value={value.tip ?? ""}
                onChange={(e) => setValue({ ...value, tip: e.target.value })}
              />
            </label>
            <label>
              Review visibility
              <select
                value={value.friends ? "friends" : "private"}
                onChange={(e) =>
                  setValue({ ...value, friends: e.target.value === "friends" })
                }
              >
                <option value="private">Private</option>
                <option value="friends">Demo friends</option>
              </select>
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save review"}
          </button>
          <Link to="/map">Cancel</Link>
        </div>
      </form>
    </section>
  );
}
