import type { Capture, PlaceCandidate, TroveNative } from "./native";

// Deterministic stand-in for the Swift plugin, used only by browser tests.
// Tests seed captures and failures through localStorage.
const MARKER = "trove-fake-native";
const places: PlaceCandidate[] = [
  ["I-TOKI", "Toki Underground", "1234 H St NE", "Washington", "DC"],
  ["I-DAIKAYA-1", "Daikaya", "705 6th St NW", "Washington", "DC"],
  ["I-DAIKAYA-2", "Daikaya", "1 Second Branch Rd", "Bethesda", "MD"],
  [null, "Nameless Noodles", "9 Alley Way", "Washington", "DC"],
].map(([providerPlaceId, name, address, city, region]) => ({
  provider: "apple",
  providerPlaceId,
  name: name!,
  address: address!,
  city: city!,
  region: region!,
}));
const read = (): Capture[] =>
  JSON.parse(localStorage.getItem(`${MARKER}-captures`) ?? "[]");
const guard = () => {
  const code = localStorage.getItem(`${MARKER}-error`);
  if (code) throw Object.assign(Error(code), { code });
};

export const fakeNative: TroveNative = {
  async searchPlaces({ query }) {
    guard();
    return {
      places: places.filter((p) =>
        p.name.toLowerCase().includes(query.toLowerCase()),
      ),
    };
  },
  async resolvePlaces({ providerPlaceIds }) {
    guard();
    return {
      places: places.filter(
        (p) =>
          p.providerPlaceId && providerPlaceIds.includes(p.providerPlaceId),
      ),
    };
  },
  async showMap({ places }) {
    localStorage.setItem(`${MARKER}-map`, JSON.stringify(places));
    return { selectedId: places[0]?.id ?? null };
  },
  async listCaptures() {
    return { captures: read() };
  },
  async ackCapture({ id }) {
    localStorage.setItem(
      `${MARKER}-captures`,
      JSON.stringify(read().filter((c) => c.id !== id)),
    );
  },
};
