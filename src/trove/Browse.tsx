import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bookmark,
  Compass,
  LayoutGrid,
  ListFilter,
  Map,
  MapPin,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
import {
  cuisineOptions,
  emptyFilters,
  filterPlaces,
  locality,
} from "./discovery";
import { geographyForPlace, mapSourceUrl } from "./geography";
import { isIOS } from "./target";
import type { Place } from "./model";
import {
  RestaurantCard,
  RestaurantPhoto,
  type PlaceActions,
} from "./Restaurant";

import { PlaceRatings } from "./Ratings";
import type { Social } from "./social";

function SelectFilter({
  label,
  all,
  items,
  value,
  change,
}: {
  label: string;
  all: string;
  items: string[];
  value: string;
  change: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">{all}</option>
        {Array.from(new Set(items.filter(Boolean)))
          .sort()
          .map((x) => (
            <option key={x}>{x}</option>
          ))}
      </select>
    </label>
  );
}

function PlacesMap({ places, social }: { places: Place[]; social?: Social }) {
  const [chosen, select] = useState("");
  const mapped = places.flatMap((p) => {
    const g = geographyForPlace(p);
    return g ? [{ p, g }] : [];
  });
  const selected = mapped.find((row) => row.p.id === chosen) ?? mapped[0];
  return (
    <div className="map-layout">
      <div>
        <div
          className="map-canvas"
          role="group"
          aria-label="Washington DC restaurant map"
        >
          {mapped.map(({ p, g }, i) => (
            <button
              key={p.id}
              className={
                "map-pin " + (selected?.p.id === p.id ? "selected" : "")
              }
              style={{ left: g.x + "%", top: g.y + "%" }}
              onClick={() => select(p.id)}
              aria-label={`Select ${p.name} on map`}
              aria-pressed={selected?.p.id === p.id}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <p className="map-credit">
          <a href={mapSourceUrl} target="_blank" rel="noreferrer">
            Map data · DC GIS
          </a>
        </p>
      </div>
      <div className="map-index">
        {selected && (
          <div className="map-feature">
            <RestaurantPhoto place={selected.p} />
            <p className="eyebrow">{selected.g.neighborhood}</p>
            <h3>
              <Link to={`/places/${selected.p.id}`}>{selected.p.name}</Link>
            </h3>
            <p>{selected.p.location}</p>
            <PlaceRatings place={selected.p} social={social} />
            <Link className="detail-link" to={`/places/${selected.p.id}`}>
              Restaurant details
            </Link>
          </div>
        )}
        {mapped.map(({ p }, i) => (
          <button
            className="map-row"
            key={p.id}
            aria-pressed={selected?.p.id === p.id}
            onClick={() => select(p.id)}
          >
            <span>{i + 1}</span>
            {p.name}
          </button>
        ))}
        {places
          .filter((p) => !geographyForPlace(p))
          .map((p) => (
            <Link className="unmapped" key={p.id} to={`/places/${p.id}`}>
              {p.name}
              <small>Coordinates unavailable</small>
            </Link>
          ))}
      </div>
    </div>
  );
}

export function Browse({
  places,
  explore,
  actions,
}: {
  places: Place[];
  explore: boolean;
  actions: PlaceActions;
}) {
  const [params, setParams] = useSearchParams();
  const [more, setMore] = useState(false);
  const [slide, setSlide] = useState(0);
  const scope = explore
    ? places
    : places
        .filter((p) => p.saved !== false)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const filters = { ...emptyFilters };
  for (const key of Object.keys(filters) as (keyof typeof filters)[])
    filters[key] = params.get(key) ?? "";
  const active = Object.values(filters).filter(Boolean).length;
  const extras = [
    "status",
    "tag",
    "city",
    "region",
    "neighborhood",
    "collection",
    "from",
    "until",
  ].filter((key) => params.get(key)).length;
  const visible = filterPlaces(scope, filters);
  const map = params.get("view") === "map";
  const set = (key: string, value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  const clear = () => setParams(map ? { view: "map" } : {}, { replace: true });
  const heroes = ["toki-underground", "maketto", "daru"].flatMap((key) =>
    scope.filter((p) => p.seed_key === key),
  );
  const hero = heroes[slide % (heroes.length || 1)];
  const collections = Array.from(
    new Set(scope.flatMap((p) => p.collections ?? [])),
  ).sort();
  return (
    <>
      {!isIOS && explore && hero ? (
        <section className="field-cover">
          <div className="cover-copy">
            <p className="eyebrow">
              <Compass size={15} /> Washington, DC
            </p>
            <h1>
              Where to
              <br />
              <em>next?</em>
            </h1>
            <p>
              Find a table in the District, from a Mount Pleasant café to a
              ramen counter on H Street.
            </p>
            <Link to="/suggest" className="primary-link">
              <Sparkles size={17} />
              Suggest for me
            </Link>
          </div>
          <div className="cover-image">
            <Link
              to={`/places/${hero.id}`}
              aria-label={`Discover ${hero.name}`}
            >
              <RestaurantPhoto place={hero} eager />
            </Link>
            <div className="cover-caption">
              <Link to={`/places/${hero.id}`}>
                <small>
                  {hero.cuisine} · {locality(hero).neighborhood}
                </small>
                <strong>{hero.name}</strong>
              </Link>
              <div className="photo-pager">
                {heroes.map((h, i) => (
                  <button
                    key={h.id}
                    onClick={() => setSlide(i)}
                    aria-label={`Feature ${h.name}`}
                    aria-pressed={hero.id === h.id}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="shelf-heading">
          <p className="eyebrow">
            <Bookmark size={15} />{" "}
            {explore ? "Restaurant guide" : "Personal library"}
          </p>
          <h1>{explore ? "Explore restaurants" : "My places"}</h1>
          <p>
            {scope.length} {scope.length === 1 ? "place" : "places"}
            {!explore &&
              ` · ${scope.filter((p) => p.status === "been").length} visited`}
          </p>
        </section>
      )}
      {!explore && collections.length > 0 && (
        <div
          className="shelf-collections"
          role="group"
          aria-label="Your collections"
        >
          {collections.map((c) => (
            <button
              key={c}
              aria-pressed={filters.collection === c}
              onClick={() =>
                set("collection", filters.collection === c ? "" : c)
              }
            >
              <Bookmark size={16} />
              {c}
              <small>
                {scope.filter((p) => p.collections?.includes(c)).length}
              </small>
            </button>
          ))}
        </div>
      )}
      <div className="browse-heading">
        <h2>{explore ? "Restaurant guide" : "Saved restaurants"}</h2>
        <Link to="/add-review" className="secondary-link">
          <Plus size={16} />
          Save a new place
        </Link>
      </div>
      <section aria-label="Filter places" className="browse-controls">
        <div className="search-box">
          <Search size={18} />
          <input
            aria-label="Search places"
            type="search"
            placeholder="Name, neighborhood, or cuisine"
            value={filters.search}
            onChange={(e) => set("search", e.target.value)}
          />
        </div>
        <SelectFilter
          label="Cuisine"
          all="All cuisines"
          items={cuisineOptions(scope)}
          value={filters.cuisine}
          change={(v) => set("cuisine", v)}
        />
        <button
          className="filters-toggle"
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          <ListFilter size={17} />
          Filters{extras > 0 && ` (${extras})`}
        </button>
      </section>
      {more && (
        <section className="more-filters">
          <label>
            Status
            <select
              value={filters.status}
              onChange={(e) => set("status", e.target.value)}
            >
              <option value="">Any status</option>
              <option value="want">Want to go</option>
              <option value="been">Been there</option>
            </select>
          </label>
          {(["city", "region", "neighborhood"] as const).map((key) => (
            <SelectFilter
              key={key}
              label={key[0].toUpperCase() + key.slice(1)}
              all={`Any ${key}`}
              items={scope.map((p) => locality(p)[key])}
              value={filters[key]}
              change={(v) => set(key, v)}
            />
          ))}
          <label>
            Tag
            <input
              value={filters.tag}
              onChange={(e) => set("tag", e.target.value)}
              placeholder="Any tag"
            />
          </label>
          {actions.collect && (
            <SelectFilter
              label="Collection"
              all="All collections"
              items={scope.flatMap((p) => p.collections ?? [])}
              value={filters.collection}
              change={(v) => set("collection", v)}
            />
          )}
          <label>
            Saved from
            <input
              type="date"
              max={filters.until || undefined}
              value={filters.from}
              onChange={(e) => set("from", e.target.value)}
            />
          </label>
          <label>
            Saved through
            <input
              type="date"
              min={filters.from || undefined}
              value={filters.until}
              onChange={(e) => set("until", e.target.value)}
            />
          </label>
        </section>
      )}
      <div className="results-toolbar">
        <span aria-live="polite">
          {visible.length} {visible.length === 1 ? "place" : "places"}
          {active > 0 && " match"}{" "}
          {active > 0 && <button onClick={clear}>Clear filters</button>}
        </span>
        <div className="view-switch">
          <button aria-pressed={!map} onClick={() => set("view", "")}>
            <LayoutGrid size={15} />
            List
          </button>
          <button
            aria-pressed={map}
            onClick={() =>
              actions.ios ? actions.ios.openMap(visible) : set("view", "map")
            }
          >
            <Map size={15} />
            Map
          </button>
        </div>
      </div>
      {!visible.length ? (
        <div className="empty">
          <MapPin />
          <h3>
            {active ? "No matching restaurants" : "Your saved places go here"}
          </h3>
          {active ? (
            <button onClick={clear}>Show all places</button>
          ) : (
            <Link to={actions.ios ? "/add-review" : "/"}>
              {actions.ios ? "Add your first place" : "Explore restaurants"}
            </Link>
          )}
        </div>
      ) : map ? (
        <PlacesMap places={visible} social={actions.social} />
      ) : (
        <div className="place-grid">
          {visible.map((p, i) => (
            <RestaurantCard
              key={p.id}
              p={p}
              actions={actions}
              savedView={!explore}
              index={i}
            />
          ))}
        </div>
      )}
    </>
  );
}
