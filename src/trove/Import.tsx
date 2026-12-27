import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  addImport,
  cleanLink,
  confirmImport,
  dismissImport,
  listImports,
  type PendingImport,
} from "./imports";
import { message } from "./message";
import type { Place } from "./model";
import { native, nativeMessage, type PlaceCandidate } from "./native";

export const importsKey = (owner: string) => ["imports", owner];
// Waits until the library has opened, because opening it creates the membership
// that the import rules require.
export const useImports = (owner: string, enabled = true) =>
  useQuery({
    queryKey: importsKey(owner),
    enabled,
    queryFn: listImports,
    retry: false,
  });
const host = (link: string) => new URL(link).hostname.replace(/^www\./, "");

export function AddPlace({ owner }: { owner: string }) {
  const imports = useImports(owner);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function paste(e: FormEvent) {
    e.preventDefault();
    const sourceUrl = cleanLink(link);
    if (!sourceUrl) return setError("Paste a link that starts with https://");
    setBusy(true);
    setError("");
    try {
      const id = crypto.randomUUID();
      await addImport({
        id,
        sourceUrl,
        sharedText: "",
        capturedAt: new Date().toISOString(),
      });
      await cache.invalidateQueries({ queryKey: importsKey(owner) });
      navigate(`/import/${id}`);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  async function dismiss(item: PendingImport) {
    if (!confirm("Remove this link?")) return;
    try {
      await dismissImport(item.id);
      await cache.invalidateQueries({ queryKey: importsKey(owner) });
    } catch (err) {
      setError(message(err));
    }
  }
  return (
    <section className="editor">
      <p className="eyebrow">Personal library</p>
      <h1>Save a discovery.</h1>
      <h2>Links to finish</h2>
      {imports.error ? (
        <p role="alert" className="error">
          Couldn’t load your links.{" "}
          <button onClick={() => imports.refetch()}>Try again</button>
        </p>
      ) : imports.data?.length ? (
        <ul className="import-list">
          {imports.data.map((item) => (
            <li key={item.id}>
              <Link to={`/import/${item.id}`}>
                {host(item.source_url)}
                <small>
                  Shared {new Date(item.captured_at).toLocaleDateString()}
                </small>
              </Link>
              <button
                className="text-button"
                onClick={() => dismiss(item)}
                aria-label={`Remove link from ${host(item.source_url)}`}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {imports.isPending
            ? "Checking for shared links…"
            : "In Instagram, tap Share, then Trove. Your links appear here."}
        </p>
      )}
      <form onSubmit={paste}>
        <label>
          Paste a link
          <input
            type="text"
            inputMode="url"
            autoCapitalize="none"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://www.instagram.com/…"
          />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button className="primary" disabled={busy || !link.trim()}>
            Continue
          </button>
          <Link to="/import/new">Add without a link</Link>
        </div>
      </form>
    </section>
  );
}

function useSearch(query: string, near: string, enabled: boolean) {
  const [result, setResult] = useState<{
    places: PlaceCandidate[];
    state: "idle" | "searching" | "done" | "error";
    error?: string;
  }>({ places: [], state: "idle" });
  const [attempt, setAttempt] = useState(0);
  const ready = enabled && query.length > 1 && near.length > 1;
  useEffect(() => {
    if (!ready) return setResult({ places: [], state: "idle" });
    // Wait for a pause in typing, and ignore answers that arrive out of order.
    let current = true;
    setResult((r) => ({ ...r, state: "searching" }));
    const timer = setTimeout(() => {
      native
        .searchPlaces({ query, near })
        .then(({ places }) => current && setResult({ places, state: "done" }))
        .catch(
          (err) =>
            current &&
            setResult({
              places: [],
              state: "error",
              error: nativeMessage(err),
            }),
        );
    }, 450);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, near, ready, attempt]);
  return { ...result, retry: () => setAttempt((n) => n + 1) };
}

export function ConfirmImport({
  owner,
  places,
}: {
  owner: string;
  places: Place[];
}) {
  const { id } = useParams();
  const imports = useImports(owner);
  const cache = useQueryClient();
  const navigate = useNavigate();
  const fresh = id === "new";
  // Stable for the life of the form, so a retry can never save twice.
  const importId = useRef(fresh ? crypto.randomUUID() : id!).current;
  const item = imports.data?.find((i) => i.id === id);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [manual, setManual] = useState(false);
  const [chosen, setChosen] = useState<PlaceCandidate>();
  const [cuisine, setCuisine] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"want" | "been">("want");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const search = useSearch(name.trim(), city.trim(), !manual && !chosen);
  if (!fresh && imports.isPending) return <p role="status">Opening link…</p>;
  if (!fresh && !item && !saving.current)
    return (
      <div className="empty">
        <h1>This link is already finished.</h1>
        <Link to="/add-review">Back to links</Link>
      </div>
    );
  const existing =
    chosen?.providerPlaceId &&
    places.find((p) => p.provider_place_id === chosen.providerPlaceId);
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    saving.current = true;
    try {
      // Only the user's own words are saved, plus Apple's place ID.
      const placeId = await confirmImport(importId, {
        name: name.trim(),
        city: city.trim(),
        location: (manual && address.trim()) || city.trim(),
        cuisine: cuisine.trim(),
        note,
        status,
        source_url: item?.source_url ?? "",
        ...(chosen?.providerPlaceId
          ? {
              place_provider: chosen.provider,
              provider_place_id: chosen.providerPlaceId,
            }
          : {}),
      });
      await cache.invalidateQueries({ queryKey: ["places", owner] });
      navigate(`/places/${placeId}`, { replace: true });
      void cache.invalidateQueries({ queryKey: importsKey(owner) });
    } catch (err) {
      saving.current = false;
      setError(message(err));
      setBusy(false);
    }
  }
  return (
    <section className="editor">
      <p className="eyebrow">Finish saving</p>
      <h1>Which restaurant is it?</h1>
      {item && (
        <p>
          <a href={item.source_url} target="_blank" rel="noreferrer">
            Open the original on {host(item.source_url)}
          </a>
        </p>
      )}
      <form onSubmit={save}>
        <div className="form-grid">
          <label>
            Restaurant name
            <input
              required
              maxLength={150}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            City
            <input
              required
              maxLength={100}
              autoComplete="off"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </label>
        </div>
        <p className="muted">
          This is how the place will appear in your library.
        </p>
        {!manual && !chosen && (
          <section className="match-panel" aria-label="Matching restaurants">
            <p role="status">
              {search.state === "searching"
                ? "Searching Apple Maps…"
                : search.state === "done"
                  ? search.places.length
                    ? "Choose the right branch."
                    : "No matches. Check the spelling, or add it yourself."
                  : search.state === "error"
                    ? search.error
                    : "Enter a name and city to find it."}
            </p>
            {search.state === "error" && (
              <button type="button" onClick={search.retry}>
                Search again
              </button>
            )}
            {search.places.map((p, i) => (
              <button
                key={p.providerPlaceId ?? i}
                type="button"
                className="candidate"
                onClick={() => setChosen(p)}
              >
                <strong>{p.name}</strong>
                <small>
                  {[p.address, p.city, p.region].filter(Boolean).join(", ")}
                </small>
              </button>
            ))}
            <button
              type="button"
              className="text-button"
              onClick={() => setManual(true)}
            >
              Can’t find it? Add it yourself
            </button>
          </section>
        )}
        {chosen && (
          <p className="match-panel">
            Matched {chosen.name}
            {chosen.address && ` · ${chosen.address}`}{" "}
            <button type="button" onClick={() => setChosen(undefined)}>
              Change
            </button>
          </p>
        )}
        {manual && (
          <label>
            Address or area (optional)
            <input
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </label>
        )}
        {existing ? (
          <p role="status">
            {existing.name} is already in your library.{" "}
            <Link to={`/places/${existing.id}`}>View your saved place</Link> or
            finish to attach this link. Your note and rating stay as they are.
          </p>
        ) : (
          (chosen || manual) && (
            <>
              <div className="form-grid">
                <label>
                  Status
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as "want" | "been")
                    }
                  >
                    <option value="want">Want to go</option>
                    <option value="been">Been there</option>
                  </select>
                </label>
                <label>
                  Cuisine (optional)
                  <input
                    maxLength={80}
                    value={cuisine}
                    onChange={(e) => setCuisine(e.target.value)}
                  />
                </label>
              </div>
              <label>
                Private note (optional)
                <textarea
                  maxLength={3000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </>
          )
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button className="primary" disabled={busy || !(chosen || manual)}>
            {busy ? "Saving…" : existing ? "Finish link" : "Save place"}
          </button>
          <Link to="/add-review">Cancel</Link>
        </div>
      </form>
    </section>
  );
}
