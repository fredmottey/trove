import type { Place } from "./model";
import { isIOS } from "./target";

type Photo = {
  src: string;
  creator: string;
  sourceUrl: string;
  license: "CC BY 2.0" | "CC BY 4.0";
};

// Only openly licensed photos belong here. CC BY requires the credit shown on
// the detail page. Restaurants without an entry use the neutral placeholder.
// Full provenance: public/images/restaurants/sources.json.
const photos: Record<string, Photo> = {
  daru: {
    src: "/images/restaurants/daru.jpg",
    creator: "Dclemens1971",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Daru_DC.jpg",
    license: "CC BY 4.0",
  },
  "toki-underground": {
    src: "/images/restaurants/toki-underground.jpg",
    creator: "angela n.",
    sourceUrl: "https://www.flickr.com/photos/34517103@N00/6271573584",
    license: "CC BY 2.0",
  },
  maketto: {
    src: "/images/restaurants/maketto.jpg",
    creator: "Bex.Walton",
    sourceUrl: "https://www.flickr.com/photos/7831824@N04/24959473961",
    license: "CC BY 2.0",
  },
  "dauphine-s": {
    src: "/images/restaurants/dauphine-s.jpg",
    creator: "Dclemens1971",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Dauphine%E2%80%99s_DC.jpg",
    license: "CC BY 4.0",
  },
  "menya-hosaki": {
    src: "/images/restaurants/menya-hosaki.jpg",
    creator: "Dclemens1971",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Menya_Hosaki.jpg",
    license: "CC BY 4.0",
  },
};

export const licenseUrls: Record<Photo["license"], string> = {
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
};

export function photoForPlace(place: Pick<Place, "seed_key">) {
  return !isIOS && place.seed_key ? photos[place.seed_key] : undefined;
}
