import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { discardCaptures } from "./imports";
import { message } from "./message";
import type { Place, Run } from "./model";
import { native } from "./native";
import { supabase } from "./supabase";
import { isIOS } from "./target";

function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  async function task(work: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    setInfo("");
    try {
      setInfo((await work()) || "");
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  const status = (
    <>
      {info && <p role="status">{info}</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </>
  );
  return { busy, task, status };
}
const check = ({ error }: { error: Error | null }) => {
  if (error) throw error;
};

// One form for new and returning people: Supabase creates the account the first
// time a code is confirmed. Password sign-in stays for existing accounts and
// for App Review, which cannot read our email.
export function SignIn() {
  const [mode, setMode] = useState<"code" | "password">("code");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, task, status } = useTask();
  const send = () =>
    task(async () => {
      check(await supabase!.auth.signInWithOtp({ email }));
      setSent(true);
      return `We sent a code to ${email}.`;
    });
  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === "password")
      return task(async () =>
        check(await supabase!.auth.signInWithPassword({ email, password })),
      );
    if (!sent) return send();
    return task(async () =>
      check(
        await supabase!.auth.verifyOtp({
          email,
          token: code.trim(),
          type: "email",
        }),
      ),
    );
  }
  if (!supabase)
    return (
      <p className="muted">
        Private sign-in is awaiting deployment configuration.
      </p>
    );
  return (
    <form onSubmit={submit}>
      <label>
        Email
        <input
          type="email"
          required
          readOnly={sent}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="username"
        />
      </label>
      {mode === "password" && (
        <label>
          Password
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
      )}
      {sent && (
        <label>
          Code from your email
          <input
            type="text"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={10}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      <div className="form-actions">
        <button className="primary" disabled={busy}>
          {mode === "password"
            ? "Sign in"
            : sent
              ? "Confirm code"
              : "Email me a code"}
        </button>
        {sent && (
          <>
            <button type="button" disabled={busy} onClick={send}>
              Send a new code
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setCode("");
              }}
            >
              Use another email
            </button>
          </>
        )}
        {!sent && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode(mode === "code" ? "password" : "code")}
          >
            {mode === "code" ? "Use a password instead" : "Use an email code"}
          </button>
        )}
        {mode === "password" && !isIOS && (
          <button
            type="button"
            disabled={busy || !email}
            onClick={() =>
              task(async () => {
                check(
                  await supabase!.auth.resetPasswordForEmail(email, {
                    redirectTo: `${window.location.origin}/profile`,
                  }),
                );
                return "If this address has an account, a password reset link will be sent.";
              })
            }
          >
            Send password reset
          </button>
        )}
      </div>
      <p className="muted">
        New here? The code creates your account. See our{" "}
        <Link to="/privacy">privacy policy</Link>.
      </p>
      {status}
    </form>
  );
}

function DeleteAccount() {
  const [asking, setAsking] = useState(false);
  const { busy, task, status } = useTask();
  if (!asking)
    return (
      <button className="text-button" onClick={() => setAsking(true)}>
        Delete account
      </button>
    );
  return (
    <section className="match-panel" aria-label="Delete account">
      <h2>Delete your account?</h2>
      <p>
        This permanently removes your account, places, notes, reviews and shared
        links. It cannot be undone.
      </p>
      <div className="form-actions">
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            task(async () => {
              check(await supabase!.rpc("trove_delete_account"));
              if (isIOS)
                await discardCaptures((await native.listCaptures()).captures);
              // The server session is already gone; clear the copy on this device.
              await supabase!.auth.signOut({ scope: "local" });
            })
          }
        >
          Delete permanently
        </button>
        <button disabled={busy} onClick={() => setAsking(false)}>
          Keep my account
        </button>
      </div>
      {status}
    </section>
  );
}

export function Account({
  owner,
  places,
  run,
  recovery,
  recovered,
}: {
  owner?: string;
  places: Place[];
  run: Run;
  recovery: boolean;
  recovered: () => void;
}) {
  const [password, setPassword] = useState("");
  const { busy, task, status } = useTask();
  return (
    <section className="editor">
      <p className="eyebrow">YOUR SPACE</p>
      <h1>{owner ? "A library of your own." : "Try it. Make it yours."}</h1>
      <div className="account-stats">
        <strong>
          {places.length}
          <small>places</small>
        </strong>
        <strong>
          {places.filter((p) => p.review).length}
          <small>reviews</small>
        </strong>
      </div>
      {owner ? (
        <>
          <p>Signed in · Your library is private.</p>
          <div className="form-actions">
            {!isIOS && (
              <button
                disabled={busy}
                onClick={() =>
                  task(async () => {
                    await run((l) => l.seed());
                    return "Starter places added. Existing entries were kept.";
                  })
                }
              >
                Add starter places
              </button>
            )}
            <button
              disabled={busy}
              onClick={() =>
                task(async () => check(await supabase!.auth.signOut()))
              }
            >
              {isIOS ? "Sign out" : "Sign out to demo"}
            </button>
          </div>
          <DeleteAccount />
        </>
      ) : isIOS ? null : (
        <>
          <div className="demo-panel">
            <h2>Your demo, your discoveries.</h2>
            <p>
              Changes stay in this browser. Reset any time to return to the DC
              starter collection.
            </p>
            <button
              onClick={() => {
                if (window.confirm("Reset demo and remove your changes?"))
                  task(() => run((l) => l.reset!()));
              }}
            >
              Reset demo
            </button>
          </div>
          <h2>Private library</h2>
          <p>
            Sign in to keep your places across devices. Demo changes stay
            separate.
          </p>
          <SignIn />
        </>
      )}
      {recovery && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            task(async () => {
              check(await supabase!.auth.updateUser({ password }));
              setPassword("");
              recovered();
              return "Password updated.";
            });
          }}
        >
          <label>
            New password
            <input
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <button disabled={busy}>Update password</button>
        </form>
      )}
      {status}
      <p className="metadata">
        <Link to="/privacy">Privacy</Link> · <Link to="/support">Support</Link>
      </p>
    </section>
  );
}
