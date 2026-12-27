import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.fredmottey.trove",
  appName: "Trove",
  webDir: "dist",
  ios: { backgroundColor: "#121612" },
  // Capacitor writes ios/App/CapApp-SPM/Package.swift. Its default Swift tools
  // version (5.9) predates iOS 18, our minimum, so the package fails to load.
  experimental: { ios: { spm: { swiftToolsVersion: "6.0" } } },
  // Shrinks the page when the keyboard opens, so it never covers a field.
  plugins: { Keyboard: { resize: "native" } },
};

export default config;
