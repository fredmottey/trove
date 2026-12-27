import Auth from "@/pages/Auth";
import { useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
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
import type { Library, Run } from "./model";
import { Browse } from "./Browse";
import { RestaurantDetail } from "./Restaurant";
import { Suggest } from "./Suggest";
import { Friends } from "./Friends";
import { diners } from "./social";
import { Account } from "./Account";
import { catalog } from "./discovery";
import { EditPlace, PlaceForm, ReviewForm } from "./forms";
import { Privacy, Support } from "./Legal";
import { message } from "./message";
import { useSession } from "./session";
import "./trove.css";

export default function Trove() {
  const cache = useQueryClient();
  const {
    session,
    ready: authReady,
    error: authError,
    recovery,
    recovered,
  } = useSession();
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
  const run: Run = async (fn) => {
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
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/support" element={<Support />} />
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
                    recovered={recovered}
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
