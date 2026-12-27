import { defineConfig, devices } from "@playwright/test";

// The iOS app's web layer in Chromium: real UI, fake native bridge, and a fake
// backend from tests/e2e/fake-supabase.ts. It does not test Swift or iOS itself.
const outDir = "node_modules/.cache/trove-ios-test";
export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "ios-mode.spec.ts",
  fullyParallel: true,
  workers: 3,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  outputDir: "test-results/ios",
  use: {
    ...devices["iPhone 13"],
    defaultBrowserType: "chromium",
    baseURL: "http://127.0.0.1:8090",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `vite build --outDir ${outDir} --emptyOutDir && vite preview --outDir ${outDir} --host 127.0.0.1 --port 8090 --strictPort`,
    url: "http://127.0.0.1:8090",
    reuseExistingServer: false,
    env: {
      VITE_APP_TARGET: "ios",
      VITE_FAKE_NATIVE: "1",
      VITE_SUPABASE_URL: "http://supabase.test",
      VITE_SUPABASE_PUBLISHABLE_KEY: "fake-key",
    },
  },
});
