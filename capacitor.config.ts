import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.fredmottey.trove",
  appName: "Trove",
  webDir: "dist",
  ios: { backgroundColor: "#121612" },
  // Shrinks the page when the keyboard opens, so it never covers a field.
  plugins: { Keyboard: { resize: "native" } },
};

export default config;
