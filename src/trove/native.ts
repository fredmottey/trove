import { registerPlugin } from "@capacitor/core";
import { fakeNative } from "./native.fake";

// Contract: docs/ios-v1/PLAN.md, section C2.
// Everything except provider and providerPlaceId is for display only: Apple's
// terms restrict storing map data, so never save these values.
export type PlaceCandidate = {
  provider: "apple";
  providerPlaceId: string | null;
  name: string;
  address: string;
  city: string;
  region: string;
};
export type Capture = {
  id: string;
  sourceUrl: string;
  sharedText: string;
  capturedAt: string;
};
export interface TroveNative {
  searchPlaces(o: {
    query: string;
    near?: string;
  }): Promise<{ places: PlaceCandidate[] }>;
  resolvePlaces(o: {
    providerPlaceIds: string[];
  }): Promise<{ places: PlaceCandidate[] }>;
  showMap(o: {
    places: { id: string; providerPlaceId: string; title: string }[];
  }): Promise<{ selectedId: string | null }>;
  listCaptures(): Promise<{ captures: Capture[] }>;
  ackCapture(o: { id: string }): Promise<void>;
}

// The fake exists for browser tests. scripts/prepare-ios.mjs fails the build if
// it ever reaches an app bundle.
export const native: TroveNative =
  import.meta.env.VITE_FAKE_NATIVE === "1"
    ? fakeNative
    : registerPlugin<TroveNative>("TroveNative");

export function nativeMessage(error: unknown) {
  const code = (error as { code?: string } | null)?.code;
  if (code === "offline")
    return "You appear to be offline. Connect to search restaurants.";
  if (code === "rate_limited")
    return "Too many searches at once. Wait a moment, then try again.";
  return "Restaurant search is not available right now. Try again.";
}
