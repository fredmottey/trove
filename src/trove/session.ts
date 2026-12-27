import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";

export function useSession() {
  const cache = useQueryClient();
  const user = useRef<string>();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const accept = (next: Session | null) => {
      // Clear private data when the person changes, not on token refreshes.
      // Supabase also reports SIGNED_IN whenever the app returns to the
      // foreground; clearing then would discard a half-finished form.
      if (user.current !== next?.user.id) cache.clear();
      user.current = next?.user.id;
      setSession(next);
      setReady(true);
    };
    supabase.auth.getSession().then(({ data, error }) => {
      if (!alive) return;
      accept(data.session);
      if (error) setError(error.message);
    });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      accept(next);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, [cache]);
  const recovered = useCallback(() => setRecovery(false), []);
  return { session, ready, error, recovery, recovered };
}
