import { useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import {
  cuisineOptions,
  emptyFilters,
  filterPlaces,
  locality,
} from "./discovery";
import type { Place } from "./model";
import { PlaceRatings } from "./Ratings";
import { RestaurantPhoto, SavePlace, type PlaceActions } from "./Restaurant";

export function Suggest({
  places,
  actions,
}: {
  places: Place[];
  actions: PlaceActions;
}) {
  const [step, setStep] = useState(0);
  const [scope, setScope] = useState("all");
  const [cuisine, setCuisine] = useState("");
  const [area, setArea] = useState("");
  const [index, setIndex] = useState(0);
  const scoped = places.filter(
    (p) => scope === "all" || (p.saved !== false && p.status === scope),
  );
  const cuisines = cuisineOptions(scoped);
  const candidates = filterPlaces(scoped, { ...emptyFilters, cuisine });
  const neighborhoods = [
    ...new Set(candidates.map((p) => locality(p).neighborhood).filter(Boolean)),
  ].sort();
  const matches = filterPlaces(candidates, {
    ...emptyFilters,
    neighborhood: area,
  });
  const pick = matches.length ? matches[index % matches.length] : undefined;
  function choices(
    items: [string, string][],
    current: string,
    change: (value: string) => void,
  ) {
    return (
      <div className="choice-grid">
        {items.map(([value, label]) => (
          <button
            key={value}
            aria-pressed={value === current}
            onClick={() => change(value)}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <section className="wizard">
      <Link className="back-link" to="/">
        Explore restaurants
      </Link>
      <div className="wizard-panel">
        <p className="eyebrow">
          <Sparkles size={16} />
          Suggest for me
        </p>
        {step < 3 ? (
          <>
            <p className="step-count">Step {step + 1} of 3</p>
            <h1>
              {
                [
                  "Where should we look?",
                  "What sounds good?",
                  "Which neighborhood?",
                ][step]
              }
            </h1>
            {step === 0 &&
              choices(
                [
                  ["all", "The whole guide"],
                  ["want", "My want-to-go list"],
                  ["been", "Somewhere I’ve been"],
                ],
                scope,
                (v) => {
                  setScope(v);
                  setCuisine("");
                  setArea("");
                },
              )}
            {step === 1 &&
              choices(
                [
                  ["", "Any cuisine"],
                  ...cuisines.map((c): [string, string] => [c, c]),
                ],
                cuisine,
                (v) => {
                  setCuisine(v);
                  setArea("");
                },
              )}
            {step === 2 &&
              choices(
                [
                  ["", "Anywhere"],
                  ...neighborhoods.map((n): [string, string] => [n, n]),
                ],
                area,
                setArea,
              )}
            <div className="inline-actions">
              {step > 0 && (
                <button onClick={() => setStep(step - 1)}>Back</button>
              )}
              <button
                className="primary"
                onClick={() => {
                  setIndex(0);
                  setStep(step + 1);
                }}
              >
                {step === 2 ? "Find a table" : "Continue"}
              </button>
            </div>
          </>
        ) : pick ? (
          <>
            <p className="step-count">
              Your pick · {(index % matches.length) + 1} of {matches.length}
            </p>
            <div className="suggest-result">
              <RestaurantPhoto place={pick} eager />
              <div>
                <h1>{pick.name}</h1>
                <PlaceRatings place={pick} social={actions.social} />
                <p>
                  {[pick.cuisine, locality(pick).neighborhood || pick.location]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p>
                  {scope === "want"
                    ? "On your want-to-go list."
                    : scope === "been"
                      ? "A place you’ve visited."
                      : "From the restaurant guide."}{" "}
                  {cuisine && `Matches your ${cuisine} choice.`}
                </p>
                <div className="inline-actions">
                  <Link className="primary-link" to={`/places/${pick.id}`}>
                    Restaurant details
                  </Link>
                  <SavePlace place={pick} {...actions} />
                </div>
              </div>
            </div>
            <div className="inline-actions">
              {matches.length > 1 && (
                <button onClick={() => setIndex(index + 1)}>
                  Try another match
                </button>
              )}
              <button onClick={() => setStep(0)}>Change preferences</button>
            </div>
          </>
        ) : (
          <>
            <h1>No matches yet.</h1>
            <p>
              Choose the whole guide or adjust your cuisine and neighborhood.
            </p>
            <button onClick={() => setStep(0)}>Change preferences</button>
          </>
        )}
      </div>
    </section>
  );
}
