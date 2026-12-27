// Runs after the iOS web build and before Capacitor copies dist/ into the app.
// Removes demo-only files, then refuses to continue if demo or test code leaked.
import { readdirSync, readFileSync, rmSync } from "node:fs";

const dir = process.argv[2] ?? "dist";
for (const demoOnly of ["images/restaurants", "maps"])
  rmSync(`${dir}/${demoOnly}`, { recursive: true, force: true });

const bundle = readdirSync(`${dir}/assets`)
  .filter((name) => /\.(js|css)$/.test(name))
  .map((name) => readFileSync(`${dir}/assets/${name}`, "utf8"))
  .join("\n");
const banned = {
  "trove-fake-native": "the fake native bridge",
  "Reset demo": "the public demo",
  "Curated starting points": "the public web shell",
  minaeats: "simulated diners",
  MICHELIN: "MICHELIN starter data",
  "Illustrative demo ratings": "sample ratings",
};
const leaks = Object.keys(banned).filter((text) => bundle.includes(text));
for (const text of leaks) console.error(`iOS bundle contains ${banned[text]}.`);
if (!bundle.includes("supabase.co") && !process.env.ALLOW_NO_BACKEND) {
  console.error(
    "No Supabase URL in the bundle. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.",
  );
  process.exitCode = 1;
}
if (leaks.length) process.exitCode = 1;
