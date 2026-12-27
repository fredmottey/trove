import { z } from "zod";
export const dimensions = ["food", "ambiance", "service", "vibe"] as const;
export const ratingNames = {
  food: "Food",
  ambiance: "Ambience",
  service: "Service",
  vibe: "Vibe",
};
const score = z.number().int().min(1).max(5).nullable();
export const reviewSchema = z
  .object({
    text: z.string().max(3000),
    food: score,
    ambiance: score,
    service: score,
    vibe: score,
    best_time: z.string().max(500).optional(),
    seating: z.string().max(500).optional(),
    tip: z.string().max(500).optional(),
    friends: z.boolean().optional(),
  })
  .refine(
    (r) => dimensions.some((d) => r[d] !== null),
    "Choose at least one rating.",
  );
const url = z
  .string()
  .max(2048)
  .refine((v) => !v || /^https:\/\//i.test(v), "Use an HTTPS link.");
export const placeSchema = z.object({
  name: z.string().trim().min(1).max(150),
  location: z.string().trim().min(1).max(300),
  cuisine: z.string().trim().max(80),
  tags: z
    .array(z.string().trim().min(1).max(30))
    .max(20)
    .transform((tags) =>
      Array.from(new Map(tags.map((t) => [t.toLowerCase(), t])).values()),
    ),
  note: z.string().max(3000),
  source_url: url,
  status: z.enum(["want", "been"]),
  collections: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  city: z.string().trim().max(100).optional(),
  region: z.string().trim().max(100).optional(),
  friends: z.boolean().optional(),
});
export type Review = z.infer<typeof reviewSchema>;
export type PlaceInput = z.infer<typeof placeSchema>;
export type Place = PlaceInput & {
  id: string;
  seed_key: string | null;
  created_at: string;
  review: Review | null;
  recognition: string | null;
  verified_on: string | null;
  place_provider?: string | null;
  provider_place_id?: string | null;
  saved?: boolean;
  shared_at?: string;
  reviewed_at?: string;
};
export interface Library {
  list(): Promise<Place[]>;
  save(input: PlaceInput, id?: string): Promise<void>;
  remove(id: string): Promise<void>;
  review(id: string, input: Review | null): Promise<void>;
  seed(): Promise<void>;
  reset?(): Promise<void>;
}

export type Run = (fn: (lib: Library) => Promise<void>) => Promise<void>;
