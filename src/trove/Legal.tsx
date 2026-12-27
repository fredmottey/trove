// DRAFT COPY: Fred must approve both pages before release (gate H6).
// Keep the list below in step with what the app actually stores and sends.
const issues = "https://github.com/fredmottey/trove/issues";

export function Privacy() {
  return (
    <section className="editor">
      <p className="eyebrow">TROVE</p>
      <h1>Privacy</h1>
      <p>Last updated December 26, 2026.</p>
      <h2>What we store</h2>
      <p>
        If you create an account, we store your email address and what you add:
        restaurant names and cities, notes, tags, ratings, reviews, and links
        you share to Trove. When you match a restaurant, we also store its Apple
        Maps place ID. Your library is private to your account.
      </p>
      <h2>What we do not do</h2>
      <p>
        We do not show ads, sell your data, track you across apps, or request
        your location. We do not open the links you share or connect to your
        Instagram account.
      </p>
      <h2>Services we use</h2>
      <p>
        Supabase stores accounts and libraries. Vercel hosts the website. In the
        iPhone app, the restaurant and city you search for are sent to Apple
        Maps. These services may keep technical logs, such as IP addresses.
      </p>
      <h2>On your device</h2>
      <p>
        The iPhone app keeps your sign-in in the Keychain and holds shared links
        until they reach your account. The public web demo stays in your
        browser.
      </p>
      <h2>Deleting your data</h2>
      <p>
        Choose Your space, then Delete account. This removes your account and
        library from the live database right away. Backups expire on our
        provider’s schedule.
      </p>
    </section>
  );
}

export function Support() {
  return (
    <section className="editor">
      <p className="eyebrow">TROVE</p>
      <h1>Support</h1>
      <h2>Save from Instagram</h2>
      <p>
        In Instagram, tap Share, then Trove. If you do not see it, scroll to the
        end of the app row, tap More and turn Trove on. Open Trove to choose the
        restaurant and finish saving.
      </p>
      <h2>The code did not arrive</h2>
      <p>
        Check your spam folder, wait a minute, then choose Send a new code.
        Codes expire after 10 minutes.
      </p>
      <h2>Report a problem</h2>
      <p>
        <a href={issues} target="_blank" rel="noreferrer">
          Open an issue on GitHub
        </a>
        . Issues are public, so leave out personal details.
      </p>
    </section>
  );
}
