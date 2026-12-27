import { native, type Capture } from "./native";
import { supabase } from "./supabase";

export type PendingImport = {
  id: string;
  source_url: string;
  captured_at: string;
};
export type ConfirmedPlace = {
  name: string;
  location: string;
  city: string;
  cuisine: string;
  note: string;
  status: "want" | "been";
  source_url: string;
  place_provider?: "apple";
  provider_place_id?: string;
};

const tracking = /^(utm_\w+|igsh|igshid|fbclid)$/i;

// Returns the first HTTPS link in pasted text, without tracking parameters.
// The link is stored, never fetched. LinkExtractor.swift applies the same rules.
export function cleanLink(text: string) {
  for (const word of text.split(/\s+/)) {
    if (!/^https:\/\//i.test(word)) continue;
    try {
      const url = new URL(word);
      for (const key of [...url.searchParams.keys()])
        if (tracking.test(key)) url.searchParams.delete(key);
      if (url.href.length <= 2048) return url.href;
    } catch {
      // Not a valid link; keep looking.
    }
  }
  return "";
}

const check = (error: { message: string } | null) => {
  if (error) throw Error(error.message);
};

export async function listImports(): Promise<PendingImport[]> {
  const { data, error } = await supabase!
    .from("trove_imports")
    .select("id,source_url,captured_at")
    .eq("state", "pending")
    .order("captured_at", { ascending: false });
  check(error);
  return data ?? [];
}

export async function addImport(capture: Capture) {
  const { error } = await supabase!.from("trove_imports").upsert(
    {
      id: capture.id,
      source_url: cleanLink(capture.sourceUrl),
      shared_text: capture.sharedText.slice(0, 5000),
      captured_at: capture.capturedAt,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  check(error);
}

export async function dismissImport(id: string) {
  const { error } = await supabase!
    .from("trove_imports")
    .update({ state: "dismissed" })
    .eq("id", id);
  check(error);
}

// The import ID makes this safe to retry after a lost response.
export async function confirmImport(id: string, place: ConfirmedPlace) {
  const { data, error } = await supabase!.rpc("trove_confirm_import", {
    p_import_id: id,
    p_place: place,
  });
  check(error);
  return data as string;
}

// Removes a capture from the phone only after the database has it. If anything
// fails in between, the file stays and the next launch tries again.
export async function moveCaptures(captures: Capture[]) {
  for (const capture of captures) {
    if (cleanLink(capture.sourceUrl)) await addImport(capture);
    await native.ackCapture({ id: capture.id });
  }
}

export async function discardCaptures(captures: Capture[]) {
  for (const { id } of captures) await native.ackCapture({ id });
}
