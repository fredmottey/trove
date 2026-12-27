import { App as Lifecycle } from "@capacitor/app";
import type { Session } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Plus, Settings, Utensils } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { Account, SignIn } from "./Account";
import { Browse } from "./Browse";
import { EditPlace, ReviewForm } from "./forms";
import { AddPlace, ConfirmImport, importsKey, useImports } from "./Import";
import { discardCaptures, moveCaptures } from "./imports";
import { Privacy, Support } from "./Legal";
import { message } from "./message";
import type { Library, Place, Run } from "./model";
import { native, nativeMessage, type Capture } from "./native";
import { RestaurantDetail, type PlaceActions } from "./Restaurant";
import { useSession } from "./session";
import { privateLibrary, supabase } from "./supabase";
import "./trove.css";

const directions = (p: Place) =>
  p.provider_place_id
    ? `https://maps.apple.com/place?place-id=${encodeURIComponent(p.provider_place_id)}`
    : `https://maps.apple.com/?q=${encodeURIComponent(`${p.name} ${p.location}`)}`;

// Runs now and whenever the app returns to the foreground.
function useOnForeground(work: () => void) {
  useEffect(() => {
    work();
    const handle = Lifecycle.addListener("resume", work);
    return () => void handle.then((h) => h.remove());
  }, [work]);
}

function Shell({ nav, children }: { nav?: ReactNode; children: ReactNode }) {
  return (
    <div className="trove-app ios-app" data-theme="dark">
      <div className="trove-body">
        <header className="trove-top">
          <Link className="mobile-logo" to="/">
            trove<span>·</span>
          </Link>
        </header>
        <main>{children}</main>
      </div>
      {nav && (
        <nav className="trove-mobile-nav" aria-label="Main navigation">
          {nav}
        </nav>
      )}
    </div>
  );
}

// Apple's own name and address, read live and never saved.
function LiveDetails({ place }: { place: Place }) {
  const id = place.provider_place_id;
  const live = useQuery({
    queryKey: ["apple-place", id],
    enabled: !!id,
    retry: false,
    queryFn: async () =>
      (await native.resolvePlaces({ providerPlaceIds: [id!] })).places[0] ??
      null,
  });
  if (!id) return null;
  return (
    <p className="address" role="status">
      {live.data
        ? [live.data.name, live.data.address, live.data.city, live.data.region]
            .filter(Boolean)
            .join(", ")
        : live.isPending
          ? "Loading address…"
          : "Address unavailable. Connect to the internet to see it."}
    </p>
  );
}

function SignedOut() {
  const navigate = useNavigate();
  // The next sign-in should open the library, not the page left behind.
  useEffect(() => navigate("/", { replace: true }), [navigate]);
  const [waiting, setWaiting] = useState(0);
  useOnForeground(
    useCallback(() => {
      native
        .listCaptures()
        .then(({ captures }) => setWaiting(captures.length))
        .catch(() => {});
    }, []),
  );
  return (
    <section className="editor">
      <p className="eyebrow">
        <Utensils size={15} /> Trove
      </p>
      <h1>Save the places you find.</h1>
      <p>
        Share a restaurant from Instagram, match it, and keep it on your own
        list and map.
      </p>
      {waiting > 0 && (
        <p className="match-panel" role="status">
          {waiting === 1 ? "1 shared link is" : `${waiting} shared links are`}{" "}
          waiting. Sign in to finish.
        </p>
      )}
      <SignIn />
    </section>
  );
}

function SignedIn({ session }: { session: Session }) {
  const owner = session.user.id;
  const cache = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const library = useMemo(() => privateLibrary(owner), [owner]);
  const query = useQuery({
    queryKey: ["places", owner],
    queryFn: () => library.list(),
    retry: false,
  });
  const joined = query.isSuccess;
  const imports = useImports(owner, joined);
  const mutation = useMutation({
    mutationFn: (fn: (lib: Library) => Promise<void>) => fn(library),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["places", owner] }),
  });
  const run: Run = async (fn) => {
    await mutation.mutateAsync(fn);
  };
  const [older, setOlder] = useState<Capture[]>([]);
  const [notice, setNotice] = useState("");
  const move = useCallback(
    async (captures: Capture[]) => {
      try {
        await moveCaptures(captures);
        setNotice("");
      } catch {
        setNotice("Shared links are safe on this phone. We’ll try again soon.");
      }
      await cache.invalidateQueries({ queryKey: importsKey(owner) });
    },
    [cache, owner],
  );
  const signedInAt = Date.parse(session.user.last_sign_in_at ?? "") || 0;
  useOnForeground(
    useCallback(() => {
      if (!joined) return;
      native
        .listCaptures()
        .then(async ({ captures }) => {
          // Links shared before this sign-in might belong to someone else.
          const before = (c: Capture) => Date.parse(c.capturedAt) < signedInAt;
          setOlder(captures.filter(before));
          const mine = captures.filter((c) => !before(c));
          if (mine.length) await move(mine);
        })
        .catch(() => setNotice("Couldn’t read shared links."));
    }, [joined, move, signedInAt]),
  );
  const decide = async (work: (c: Capture[]) => Promise<void>) => {
    await work(older);
    setOlder([]);
  };
  const openMap = async (visible: Place[]) => {
    const mapped = visible.filter((p) => p.provider_place_id);
    setNotice(
      mapped.length < visible.length
        ? `${visible.length - mapped.length} of ${visible.length} places have no map location. They stay in your list.`
        : "",
    );
    if (!mapped.length) return;
    try {
      const { selectedId } = await native.showMap({
        places: mapped.map((p) => ({
          id: p.id,
          providerPlaceId: p.provider_place_id!,
          title: p.name,
        })),
      });
      if (selectedId) navigate(`/places/${selectedId}`);
    } catch (err) {
      setNotice(nativeMessage(err));
    }
  };
  const places = query.data ?? [];
  const actions: PlaceActions = {
    run,
    busy: mutation.isPending,
    ios: {
      openMap,
      directions,
      details: (place) => <LiveDetails place={place} />,
    },
  };
  const pending = imports.data?.length ?? 0;
  const nav = (
    <>
      <NavLink to="/" end>
        <Bookmark size={19} />
        <span>My places</span>
      </NavLink>
      <NavLink to="/add-review">
        <Plus size={19} />
        <span>{pending ? `Add (${pending})` : "Add"}</span>
      </NavLink>
      <NavLink to="/profile">
        <Settings size={19} />
        <span>Your space</span>
      </NavLink>
    </>
  );
  const mine = (
    <Browse key="saved" places={places} actions={actions} explore={false} />
  );
  return (
    <Shell nav={nav}>
      {older.length > 0 && (
        <section className="match-panel" aria-label="Shared links">
          <p>
            {older.length === 1
              ? "A link was shared"
              : `${older.length} links were shared`}{" "}
            on this phone before you signed in. Add{" "}
            {older.length === 1 ? "it" : "them"} to this account?
          </p>
          <div className="form-actions">
            <button className="primary" onClick={() => decide(move)}>
              Add to my account
            </button>
            <button onClick={() => decide(discardCaptures)}>Remove</button>
          </div>
        </section>
      )}
      {notice && (
        <p className="demo-notice" role="status">
          {notice}
        </p>
      )}
      {query.isPending ? (
        <p role="status">Opening your library…</p>
      ) : query.error && !query.data ? (
        <div className="empty">
          <h1>Couldn’t open your library</h1>
          <p role="alert">{message(query.error)}</p>
          <button onClick={() => query.refetch()}>Try again</button>
          <button onClick={() => supabase!.auth.signOut({ scope: "local" })}>
            Sign out
          </button>
        </div>
      ) : (
        <Routes>
          <Route path="/" element={mine} />
          <Route path="/map" element={mine} />
          <Route path="/add-review" element={<AddPlace owner={owner} />} />
          <Route
            path="/import/:id"
            element={
              <ConfirmImport key={pathname} owner={owner} places={places} />
            }
          />
          <Route
            path="/places/:id"
            element={<RestaurantDetail places={places} actions={actions} />}
          />
          <Route
            path="/places/:id/edit"
            element={<EditPlace places={places} run={run} demo={false} />}
          />
          <Route
            path="/places/:id/review"
            element={
              <ReviewForm
                key={pathname}
                places={places}
                run={run}
                demo={false}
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
                recovery={false}
                recovered={() => {}}
              />
            }
          />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/support" element={<Support />} />
          <Route
            path="*"
            element={
              <div className="empty">
                <h1>That page isn’t here.</h1>
                <Link to="/">Back to my places</Link>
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
    </Shell>
  );
}

export default function IosApp() {
  const { session, ready, error } = useSession();
  const { pathname } = useLocation();
  useEffect(() => {
    if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  }, [pathname]);
  if (session) return <SignedIn key={session.user.id} session={session} />;
  return (
    <Shell>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!ready ? (
        <p role="status">Opening Trove…</p>
      ) : pathname === "/privacy" ? (
        <Privacy />
      ) : pathname === "/support" ? (
        <Support />
      ) : (
        <SignedOut />
      )}
    </Shell>
  );
}
