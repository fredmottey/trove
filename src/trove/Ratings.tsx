import { ratingNames, dimensions, type Place, type Review } from "./model";
import type { Social } from "./social";
import { isIOS } from "./target";

type Scores = Pick<Review, (typeof dimensions)[number]>;

// Illustrative scorecards for the public walkthrough only. Never saved as diner reviews.
const examples: Record<string, [number, number, number]> = {
  daru: [5, 4, 4],
  lapis: [4, 5, 4],
  "the-red-hen": [5, 4, 5],
  "toki-underground": [5, 3, 4],
  maketto: [4, 5, 3],
  sababa: [4, 4, 5],
  "queen%E2%80%99s-english": [5, 4, 4],
  "dauphine-s": [4, 5, 5],
  elle: [4, 5, 4],
  "la-tejana": [5, 3, 5],
  "menya-hosaki": [5, 4, 3],
  zaytinya: [4, 5, 4],
};

export function RatingBreakdown({
  reviews,
  label,
}: {
  reviews: Scores[];
  label: string;
}) {
  const parts = dimensions.map((key) => {
    const values = reviews.flatMap((review) =>
      review[key] == null ? [] : [review[key]],
    );
    const mean = values.length
      ? values.reduce((a, b) => a + b, 0) / values.length
      : null;
    return { key, mean, count: values.length };
  });
  const rated = parts.flatMap((part) => (part.mean == null ? [] : [part.mean]));
  const overall = rated.length
    ? rated.reduce((a, b) => a + b, 0) / rated.length
    : null;
  return (
    <div className="rating-breakdown">
      <div className="rating-heading">
        <span>{label}</span>
        <strong>Overall {overall?.toFixed(1) ?? "—"} / 5</strong>
      </div>
      <dl>
        {parts
          .filter((part) => part.key !== "vibe" || part.count)
          .map((part) => (
            <div key={part.key}>
              <dt>{ratingNames[part.key]}</dt>
              <dd>
                {part.mean?.toFixed(1) ?? "Unrated"}
                {reviews.length > 1 && (
                  <small>
                    {part.count} {part.count === 1 ? "rating" : "ratings"}
                  </small>
                )}
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

export function PlaceRatings({
  place,
  social,
}: {
  place: Place;
  social?: Social;
}) {
  if (place.review)
    return <RatingBreakdown label="Your ratings" reviews={[place.review]} />;
  const friends = social?.activity.flatMap((a) =>
    a.kind === "review" && a.place.id === place.id && a.place.review
      ? [a.place.review]
      : [],
  );
  if (friends?.length)
    return <RatingBreakdown label="Friend ratings" reviews={friends} />;
  const example =
    !isIOS && social && place.seed_key && examples[place.seed_key];
  if (example) {
    const [food, ambiance, service] = example;
    return (
      <RatingBreakdown
        label="Illustrative demo ratings"
        reviews={[{ food, ambiance, service, vibe: null }]}
      />
    );
  }
  return <RatingBreakdown label="No ratings yet" reviews={[]} />;
}
