import Auth from "@/pages/Auth";
import { ZodError } from "zod";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useNavigate,
  useLocation,
  useParams,
} from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowUpRight,
  Bookmark,
  Compass,
  MapPin,
  Plus,
  Settings,
  Utensils,
  Users,
} from "lucide-react";
import { DEMO_KEY, demoLibrary, type DemoLibrary } from "./demo";
import { privateLibrary, supabase } from "./supabase";
import {
  dimensions,
  ratingNames,
  placeSchema,
  reviewSchema,
  type Library,
  type Run,
  type Place,
  type PlaceInput,
  type Review,
} from "./model";
import { Browse } from "./Browse";
import { RatingBreakdown } from "./Ratings";
import { RestaurantDetail } from "./Restaurant";
import { Suggest } from "./Suggest";
import { Friends } from "./Friends";
import { diners } from "./social";
import { catalog, normalize } from "./discovery";
import "./trove.css";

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
const message = (error: unknown) =>
  error instanceof ZodError
    ? error.issues.map((issue) => issue.message).join(" ")
    : error instanceof Error
      ? error.message
      : "Something went wrong. Please try again.";
export default function Trove() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [recovery, setRecovery] = useState(false);
  const [authError, setAuthError] = useState("");
  const cache = useQueryClient();
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (alive) {
        setSession(data.session);
        setAuthReady(true);
        if (error) setAuthError(error.message);
      }
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      cache.clear();
      setSession(next);
      setAuthReady(true);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [cache]);
  const { pathname } = useLocation();
  useEffect(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  }, [pathname]);
  const owner = session?.user.id;
  const library = useMemo(
    () => (owner ? privateLibrary(owner) : demoLibrary(window.localStorage)),
    [owner],
  );
  const demo = !owner ? (library as DemoLibrary) : undefined;
  useEffect(() => {
    if (!demo) return;
    const refresh = (event: StorageEvent) => {
      if (!event.key || event.key === DEMO_KEY)
        void cache.invalidateQueries({ queryKey: ["places", "demo"] });
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [cache, demo]);
  const query = useQuery({
    queryKey: ["places", owner ?? "demo"],
    queryFn: async () => ({
      rows: await library.list(),
      social: demo?.social(),
    }),
    enabled: authReady,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (run: (lib: Library) => Promise<void>) => run(library),
    onSuccess: () =>
      cache.invalidateQueries({ queryKey: ["places", owner ?? "demo"] }),
  });
  const run = async (fn: (lib: Library) => Promise<void>) => {
    await mutation.mutateAsync(fn);
  };
  const rows = query.data?.rows ?? [];
  const places = rows.filter((p) => p.saved !== false);
  const social = query.data?.social;
  const directory = catalog(rows, social);
  const actions = {
    social,
    run,
    busy: mutation.isPending,
    collect: demo ? (id: string) => run(() => demo.collect(id)) : undefined,
  };
  const nav = [
    ["/", "Explore", Compass],
    ["/map", "My places", Bookmark],
    ["/add-review", "Add a place", Plus],
    ...(!owner ? [["/friends", "Friends", Users] as const] : []),
    ["/profile", "Your space", Settings],
  ] as const;
  return (
    <div className="trove-app" data-theme="dark">
      <aside className="trove-sidebar">
        <Link to="/" className="trove-logo">
          <Utensils size={23} /> trove<span>·</span>
        </Link>
        <p className="side-caption">Restaurant field guide</p>
        <nav aria-label="Main navigation">
          {nav.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end>
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <MapPin size={18} />
          <div>
            Washington, DC<small>District of Columbia</small>
          </div>
        </div>
      </aside>
      <div className="trove-body">
        <header className="trove-top">
          <Link className="mobile-logo" to="/">
            trove<span>·</span>
          </Link>
          <span className="location-label">
            <MapPin size={15} /> Washington, DC
          </span>
          <Link to="/profile" className="mode-pill">
            {owner
              ? "Private library"
              : `Demo · ${diners.find((d) => d.id === social?.active)?.name ?? "Alex"}`}{" "}
            <ArrowUpRight size={14} />
          </Link>
        </header>
        <main>
          {owner && (
            <div className="demo-notice">
              Your private library · Only you can see your places and reviews.
            </div>
          )}
          {authError && (
            <p role="alert" className="error">
              {authError}
            </p>
          )}
          {!authReady || query.isPending ? (
            <p role="status">Opening your library…</p>
          ) : query.error ? (
            <div className="empty">
              <h1>Couldn’t open your library</h1>
              <p role="alert">{message(query.error)}</p>
              <button onClick={() => query.refetch()}>Try again</button>
              {!owner && (
                <button onClick={() => run((l) => l.reset!())}>
                  Reset demo
                </button>
              )}
              {owner && (
                <button onClick={() => supabase!.auth.signOut()}>
                  Return to demo
                </button>
              )}
            </div>
          ) : (
            <Routes key={owner ?? social?.active}>
              <Route path="/auth" element={<Auth />} />
              <Route
                path="/"
                element={
                  <Browse
                    key="explore"
                    places={directory}
                    actions={actions}
                    explore
                  />
                }
              />
              <Route
                path="/map"
                element={
                  <Browse
                    key="saved"
                    places={directory}
                    actions={actions}
                    explore={false}
                  />
                }
              />
              <Route
                path="/suggest"
                element={<Suggest places={directory} actions={actions} />}
              />
              {demo && social && (
                <Route
                  path="/friends"
                  element={
                    <Friends
                      places={directory}
                      social={social}
                      actions={actions}
                      connect={(id, action) =>
                        run(() => demo.connect(id, action))
                      }
                      switchDiner={(id) => run(() => demo.switchDiner(id))}
                    />
                  }
                />
              )}
              <Route
                path="/places/:id"
                element={
                  <RestaurantDetail
                    places={directory}
                    actions={actions}
                    social={social}
                  />
                }
              />
              <Route
                path="/add-review"
                element={
                  <PlaceForm
                    key={`new-${owner}`}
                    run={run}
                    demo={!!demo}
                    places={directory}
                  />
                }
              />
              <Route
                path="/places/:id/edit"
                element={<EditPlace places={places} run={run} demo={!!demo} />}
              />
              <Route
                path="/places/:id/review"
                element={
                  <ReviewForm
                    key={pathname}
                    places={rows}
                    run={run}
                    demo={!!demo}
                  />
                }
              />
              <Route
                path="/profile"
                element={
                  <Account
                    owner={owner}
                    places={places}
                    run={run}
                    recovery={recovery}
                    recovered={() => setRecovery(false)}
                  />
                }
              />
              <Route
                path="*"
                element={
                  <div className="empty">
                    <h1>That place isn’t here.</h1>
                    <Link to="/">Back to your library</Link>
                  </div>
                }
              />
            </Routes>
          )}
          {mutation.error && (
            <p role="alert" className="error">
              {message(mutation.error)}
            </p>
          )}
          <footer>
            Curated starting points, your own discoveries.{" "}
            <a
              href="https://guide.michelin.com/en/us/district-of-columbia/restaurants/bib-gourmand"
              target="_blank"
              rel="noreferrer"
            >
              DC selection ↗
            </a>
            <span>Independent prototype · Not affiliated with MICHELIN</span>
          </footer>
        </main>
      </div>
      <nav className="trove-mobile-nav" aria-label="Mobile navigation">
        {nav.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} end>
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
function EditPlace({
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
function PlaceForm({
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
function ReviewForm({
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
function Account({
  owner,
  places,
  run,
  recovery,
  recovered,
}: {
  owner?: string;
  places: Place[];
  run: Run;
  recovery: boolean;
  recovered: () => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function auth(action: "login" | "reset" | "password" | "logout") {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      if (!supabase)
        throw Error(
          "Private libraries are not configured on this deployment yet. The public demo is ready to use.",
        );
      const result =
        action === "login"
          ? await supabase.auth.signInWithPassword({ email, password })
          : action === "reset"
            ? await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/profile`,
              })
            : action === "password"
              ? await supabase.auth.updateUser({ password })
              : await supabase.auth.signOut();
      if (result.error) throw result.error;
      if (action === "reset")
        setInfo(
          "If this address has an account, a password reset link will be sent.",
        );
      if (action === "password") {
        setInfo("Password updated.");
        setPassword("");
        recovered();
      }
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="editor">
      <p className="eyebrow">YOUR SPACE</p>
      <h1>{owner ? "A library of your own." : "Try it. Make it yours."}</h1>
      <div className="account-stats">
        <strong>
          {places.length}
          <small>places</small>
        </strong>
        <strong>
          {places.filter((p) => p.review).length}
          <small>reviews</small>
        </strong>
      </div>
      {owner ? (
        <>
          <p>Signed in · Your library is private.</p>
          <button
            onClick={() =>
              run((l) => l.seed())
                .then(() =>
                  setInfo("Starter places added. Existing entries were kept."),
                )
                .catch((e) => setError(message(e)))
            }
          >
            Add starter places
          </button>
          <button disabled={busy} onClick={() => auth("logout")}>
            Sign out to demo
          </button>
        </>
      ) : (
        <>
          <div className="demo-panel">
            <h2>Your demo, your discoveries.</h2>
            <p>
              Changes stay in this browser. Reset any time to return to the DC
              starter collection.
            </p>
            <button
              onClick={() => {
                if (window.confirm("Reset demo and remove your changes?"))
                  run((l) => l.reset!()).catch((e) => setError(message(e)));
              }}
            >
              Reset demo
            </button>
          </div>
          <h2>Private library</h2>
          <p>
            Have an invitation? Sign in to keep your places across devices. Demo
            changes stay separate.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              auth("login");
            }}
          >
            <label>
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </label>
            <label>
              Password
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            <button className="primary" disabled={busy || !supabase}>
              Sign in
            </button>
            <button
              type="button"
              disabled={busy || !email || !supabase}
              onClick={() => auth("reset")}
            >
              Send password reset
            </button>
            {!supabase && (
              <p className="muted">
                Private sign-in is awaiting deployment configuration. No login
                is needed for the demo.
              </p>
            )}
          </form>
        </>
      )}
      {recovery && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            auth("password");
          }}
        >
          <label>
            New password
            <input
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <button disabled={busy}>Update password</button>
        </form>
      )}
      {info && <p role="status">{info}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  );
}
