import type { Page } from "@playwright/test";

// A tiny in-memory backend covering only the requests the iOS app makes. SQL
// rules are tested for real in tests/imports.test.ts and supabase/tests.
type Row = Record<string, unknown> & { id: string };
type Account = { id: string; member: boolean; places: Row[]; imports: Row[] };

export async function fakeSupabase(page: Page) {
  const accounts = new Map<string, Account>();
  const fail = new Set<string>(); // "METHOD path" entries fail until removed
  const requests: string[] = [];
  const account = (email: string) => {
    if (!accounts.has(email))
      accounts.set(email, {
        id: `00000000-0000-4000-8000-${String(accounts.size + 1).padStart(12, "0")}`,
        member: false,
        places: [],
        imports: [],
      });
    return accounts.get(email)!;
  };
  const session = (email: string) => {
    const part = (v: object) =>
      Buffer.from(JSON.stringify(v)).toString("base64url");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return {
      access_token: `${part({ alg: "HS256" })}.${part({ email, exp })}.x`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      refresh_token: "r",
      user: {
        id: account(email).id,
        email,
        aud: "authenticated",
        last_sign_in_at: new Date().toISOString(),
      },
    };
  };
  await page.route("http://supabase.test/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const key = `${request.method()} ${url.pathname}`;
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    const reply = (json: unknown, status = 200) =>
      route.fulfill({ status, headers, json });
    if (request.method() === "OPTIONS") return reply({});
    requests.push(key);
    if (fail.has(key)) return reply({ message: "Temporary failure" }, 500);
    const body = request.postDataJSON?.() ?? {};
    if (key === "POST /auth/v1/otp") return reply({});
    if (key === "POST /auth/v1/verify")
      return body.token === "123456"
        ? reply(session(body.email))
        : reply(
            {
              code: "otp_expired",
              msg: "Token has expired or is invalid",
            },
            403,
          );
    if (key === "POST /auth/v1/logout") return reply({}, 200);

    const token = request.headers().authorization?.split(".")[1] ?? "";
    const { email } = JSON.parse(
      Buffer.from(token, "base64url").toString() || "{}",
    );
    const me = accounts.get(email);
    if (!me) return reply({ message: "Not signed in" }, 401);
    const id = url.searchParams.get("id")?.replace("eq.", "");
    const single = request.headers().accept?.includes("vnd.pgrst.object");
    switch (key) {
      case "GET /rest/v1/trove_members":
        return reply(me.member ? [{ user_id: me.id }] : []);
      case "POST /rest/v1/rpc/trove_join":
        me.member = true;
        return reply(null);
      case "GET /rest/v1/trove_places":
        return reply(me.places);
      case "PATCH /rest/v1/trove_places": {
        const row = me.places.find((p) => p.id === id)!;
        Object.assign(row, body);
        return reply(single ? { id } : [{ id }]);
      }
      case "POST /rest/v1/rpc/trove_publish_review": {
        const row = me.places.find((p) => p.id === body.p_place_id)!;
        row.status = "been";
        row.trove_reviews = {
          text: body.p_text,
          food: body.p_food,
          ambiance: body.p_ambiance,
          service: body.p_service,
          vibe: body.p_vibe,
        };
        return reply(null);
      }
      case "GET /rest/v1/trove_imports":
        return reply(me.imports.filter((i) => i.state === "pending"));
      case "POST /rest/v1/trove_imports": {
        const row = Array.isArray(body) ? body[0] : body;
        if (!me.imports.some((i) => i.id === row.id))
          me.imports.push({ state: "pending", ...row });
        return reply(null, 201);
      }
      case "PATCH /rest/v1/trove_imports":
        Object.assign(
          me.imports.find((i) => i.id === id)!,
          body,
        );
        return reply(null);
      case "POST /rest/v1/rpc/trove_confirm_import": {
        const { p_import_id, p_place: p } = body;
        const item = me.imports.find((i) => i.id === p_import_id);
        if (item?.place_id) return reply(item.place_id);
        let place = me.places.find(
          (x) =>
            p.provider_place_id && x.provider_place_id === p.provider_place_id,
        );
        if (!place) {
          place = {
            seed_key: null,
            recognition: null,
            verified_on: null,
            tags: [],
            trove_reviews: null,
            created_at: new Date().toISOString(),
            ...p,
            id: crypto.randomUUID(),
          } as Row;
          me.places.push(place);
        }
        if (item) Object.assign(item, { state: "saved", place_id: place.id });
        return reply(place.id);
      }
      case "POST /rest/v1/rpc/trove_delete_account":
        accounts.delete(email);
        return reply(null);
    }
    return reply({ message: `Unexpected ${key}` }, 501);
  });
  return { account, fail, requests };
}
