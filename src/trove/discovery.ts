import { geographyForPlace } from "./geography";
import type { Place } from "./model";
import { starterPlaces } from "./seeds";
import type { Social } from "./social";

export const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .toLowerCase()
    .trim();
const asian = new Set([
  "asian",
  "asian fusion",
  "east asian",
  "southeast asian",
  "south asian",
  "chinese",
  "cantonese",
  "sichuan",
  "japanese",
  "korean",
  "thai",
  "vietnamese",
  "taiwanese",
  "filipino",
  "indonesian",
  "malaysian",
  "singaporean",
  "cambodian",
  "laotian",
  "burmese",
  "indian",
  "pakistani",
  "bangladeshi",
  "nepali",
  "sri lankan",
  "afghan",
]);
export function cuisineMatches(label: string, choice: string) {
  const target = normalize(choice);
  if (!target || normalize(label) === target) return true;
  return label
    .split(/[,/&]/)
    .map(normalize)
    .some((c) => c === target || (target === "asian" && asian.has(c)));
}
export function cuisineOptions(places: Place[]) {
  const labels = places
    .flatMap((p) => p.cuisine.split(/[,/&]/).map((c) => c.trim()))
    .filter(Boolean);
  if (places.some((p) => cuisineMatches(p.cuisine, "Asian")))
    labels.push("Asian");
  return [...new Map(labels.map((c) => [normalize(c), c])).values()].sort();
}
export function locality(p: Place) {
  const geo = geographyForPlace(p);
  const bits = p.location.split(",").map((s) => s.trim());
  return {
    city: p.city || geo?.city || (bits.length >= 2 ? bits.at(-2) : "") || "",
    region:
      p.region || geo?.region || (bits.length >= 2 ? bits.at(-1) : "") || "",
    neighborhood: geo?.neighborhood ?? "",
  };
}
export function catalog(rows: Place[], social?: Social): Place[] {
  if (!social) return rows;
  const items = new Map(
    starterPlaces().map((p) => [
      p.id,
      { ...p, saved: false, created_at: "", tags: [] } as Place,
    ]),
  );
  for (const a of social.activity)
    if (!items.has(a.place.id))
      items.set(a.place.id, { ...a.place, review: null });
  for (const p of rows) items.set(p.id, p);
  return [...items.values()];
}
export type Filters = {
  search: string;
  cuisine: string;
  status: string;
  tag: string;
  city?: string;
  region?: string;
  neighborhood?: string;
  collection?: string;
  from?: string;
  until?: string;
};
export const emptyFilters: Required<Filters> = {
  search: "",
  cuisine: "",
  status: "",
  tag: "",
  city: "",
  region: "",
  neighborhood: "",
  collection: "",
  from: "",
  until: "",
};
export function localDate(at: string) {
  const d = new Date(at);
  if (!Number.isFinite(d.getTime())) return "";
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function filterPlaces(places: Place[], f: Filters) {
  return places.filter((p) => {
    const { city, region, neighborhood } = locality(p);
    const saved = p.saved !== false;
    const date = saved ? localDate(p.created_at) : "";
    const haystack = normalize(
      [
        p.name,
        p.location,
        city,
        region,
        neighborhood,
        p.cuisine,
        ...p.tags,
        ...(p.collections ?? []),
      ].join(" "),
    );
    return (
      normalize(f.search)
        .split(/\s+/)
        .every((word) => haystack.includes(word)) &&
      cuisineMatches(p.cuisine, f.cuisine) &&
      (!f.status || (saved && p.status === f.status)) &&
      (!f.tag || p.tags.some((t) => normalize(t).includes(normalize(f.tag)))) &&
      (!f.city || city === f.city) &&
      (!f.region || region === f.region) &&
      (!f.neighborhood || neighborhood === f.neighborhood) &&
      (!f.collection ||
        p.collections?.some((c) => normalize(c) === normalize(f.collection))) &&
      (!f.from || (date && date >= f.from)) &&
      (!f.until || (date && date <= f.until))
    );
  });
}
