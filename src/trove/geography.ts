import type { Place } from "./model";

// The basemap uses a linear WGS84 projection across this DC extent.
export const mapBounds = {
  west: -77.075,
  east: -76.971,
  south: 38.888,
  north: 38.95,
} as const;
export const mapSourceUrl = "https://opendata.dc.gov/";
export const addressSourceUrl =
  "https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Location_WebMercator/MapServer/0";

type Branch = {
  address: string;
  marId: number;
  latitude: number;
  longitude: number;
  neighborhood: string;
  website: string;
};

// Coordinates match the seed street addresses to DC's Master Address Repository.
// Source layers and neighborhood references are documented in /maps/sources.json.
const branches: Record<string, Branch> = {
  daru: {
    address: "1451 MARYLAND AVENUE NE",
    marId: 63093,
    latitude: 38.8996484,
    longitude: -76.9838436,
    neighborhood: "H Street Corridor",
    website: "https://www.darudc.com/",
  },
  lapis: {
    address: "1847 COLUMBIA ROAD NW",
    marId: 300764,
    latitude: 38.9212946,
    longitude: -77.0439215,
    neighborhood: "Adams Morgan",
    website: "https://www.lapisdc.com/",
  },
  "the-red-hen": {
    address: "1822 1ST STREET NW",
    marId: 227228,
    latitude: 38.915008,
    longitude: -77.0123831,
    neighborhood: "Bloomingdale",
    website: "https://theredhendc.com/",
  },
  "toki-underground": {
    address: "1234 H STREET NE",
    marId: 70292,
    latitude: 38.9004171,
    longitude: -76.9890351,
    neighborhood: "H Street Corridor",
    website: "https://www.tokiunderground.com/locations/washington-dc/",
  },
  maketto: {
    address: "1351 H STREET NE",
    marId: 286091,
    latitude: 38.8999969,
    longitude: -76.9866747,
    neighborhood: "H Street Corridor",
    website: "https://maketto1351.com/restaurant/",
  },
  sababa: {
    address: "3311 CONNECTICUT AVENUE NW",
    marId: 276059,
    latitude: 38.9339153,
    longitude: -77.0570911,
    neighborhood: "Cleveland Park",
    website: "https://www.sababauptown.com/",
  },
  "queen%E2%80%99s-english": {
    address: "3410 11TH STREET NW",
    marId: 230949,
    latitude: 38.9321432,
    longitude: -77.0285364,
    neighborhood: "Columbia Heights",
    website: "https://www.queensenglishdc.com/",
  },
  "dauphine-s": {
    address: "1100 15TH STREET NW",
    marId: 278811,
    latitude: 38.9040273,
    longitude: -77.0349866,
    neighborhood: "Downtown",
    website: "https://www.dauphinesdc.com/",
  },
  elle: {
    address: "3221 MOUNT PLEASANT STREET NW",
    marId: 284607,
    latitude: 38.9318445,
    longitude: -77.0383162,
    neighborhood: "Mount Pleasant",
    website: "https://www.eatatelle.com/",
  },
  "la-tejana": {
    address: "3211 MOUNT PLEASANT STREET NW",
    marId: 233544,
    latitude: 38.9315229,
    longitude: -77.0382375,
    neighborhood: "Mount Pleasant",
    website: "https://www.latejanadc.com/",
  },
  "menya-hosaki": {
    address: "845 UPSHUR STREET NW",
    marId: 252456,
    latitude: 38.9420962,
    longitude: -77.0246835,
    neighborhood: "Petworth",
    website: "https://www.menyahosakidc.com/",
  },
  zaytinya: {
    address: "701 9TH STREET NW",
    marId: 242895,
    latitude: 38.8990718,
    longitude: -77.02344,
    neighborhood: "Penn Quarter",
    website: "https://www.zaytinya.com/location/washington-dc/",
  },
};

function normalizedAddress(location: string) {
  return location
    .toUpperCase()
    .replace(/\./g, "")
    .replace(/\bAVE\b/g, "AVENUE")
    .replace(/\bRD\b/g, "ROAD")
    .replace(/\bST\b/g, "STREET")
    .replace(/\bMT\b/g, "MOUNT")
    .replace(/[,\s]+/g, " ")
    .trim();
}

export function geographyForPlace(place: Pick<Place, "seed_key" | "location">) {
  const branch = place.seed_key ? branches[place.seed_key] : undefined;
  if (
    !branch ||
    normalizedAddress(place.location) !== branch.address + " WASHINGTON DC"
  )
    return undefined;

  return {
    ...branch,
    city: "Washington",
    region: "DC",
    country: "United States",
    x:
      (100 * (branch.longitude - mapBounds.west)) /
      (mapBounds.east - mapBounds.west),
    y:
      (100 * (mapBounds.north - branch.latitude)) /
      (mapBounds.north - mapBounds.south),
  };
}
