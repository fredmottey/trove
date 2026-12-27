// Real PostgreSQL engine (PGlite). supabase/tests repeats the key checks against
// a full local Supabase stack in CI.
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const A = "10000000-0000-0000-0000-000000000001";
const B = "10000000-0000-0000-0000-000000000002";
const IMPORT = "30000000-0000-0000-0000-000000000001";
let db: PGlite;

const as = (user: string) =>
  db.exec(
    `reset role; set role authenticated; set "request.jwt.claim.sub"='${user}';`,
  );
const confirm = async (id: string, place: object) =>
  (
    await db.query<{ id: string }>(
      "select public.trove_confirm_import($1,$2) as id",
      [id, JSON.stringify(place)],
    )
  ).rows[0].id;
const count = async (table: string) =>
  (await db.query(`select 1 from public.${table}`)).rows.length;
const toki = {
  name: "Toki",
  location: "Washington",
  city: "Washington",
  note: "First note",
  tags: ["ramen"],
  place_provider: "apple",
  provider_place_id: "I-TOKI",
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema auth,public to authenticated,anon;
 grant execute on function auth.uid() to authenticated,anon;
 alter default privileges in schema public grant all on tables to authenticated,anon;
 alter default privileges in schema public grant execute on functions to authenticated,anon;`);
  for (const name of readdirSync("supabase/migrations").sort())
    if (name.endsWith(".sql"))
      await db.exec(readFileSync(`supabase/migrations/${name}`, "utf8"));
  await db.exec(
    `insert into auth.users(id,email) values('${A}','a@test'),('${B}','b@test')`,
  );
}, 15000);
afterAll(() => db.close());

describe("open accounts and imports", () => {
  it("lets a new account join itself, repeatedly", async () => {
    await as(A);
    await expect(
      db.query(`insert into public.trove_members values('${A}')`),
    ).rejects.toMatchObject({ code: "42501" });
    await db.query("select public.trove_join()");
    await db.query("select public.trove_join()");
    expect(await count("trove_members")).toBe(1);
    await as(B);
    await db.query("select public.trove_join()");
  });

  it("confirms once, however often it is retried", async () => {
    await as(A);
    await db.query(
      "insert into public.trove_imports(id,source_url) values($1,$2)",
      [IMPORT, "https://www.instagram.com/p/abc/"],
    );
    const first = await confirm(IMPORT, toki);
    expect(await confirm(IMPORT, toki)).toBe(first);
    expect(await count("trove_places")).toBe(1);
    const { rows } = await db.query("select * from public.trove_places");
    expect(rows[0]).toMatchObject({
      source_url: "https://www.instagram.com/p/abc/",
      city: "Washington",
      tags: ["ramen"],
      status: "want",
    });
  });

  it("keeps the note, status and review of a restaurant already saved", async () => {
    await as(A);
    const place = (
      await db.query<{ id: string }>("select id from public.trove_places")
    ).rows[0].id;
    await db.query(
      "select public.trove_publish_review($1,'Great',5,null,null,null)",
      [place],
    );
    const again = await confirm("30000000-0000-0000-0000-000000000002", {
      ...toki,
      note: "Second note",
      status: "want",
    });
    expect(again).toBe(place);
    expect(
      (await db.query("select note,status from public.trove_places")).rows,
    ).toEqual([{ note: "First note", status: "been" }]);
    expect(await count("trove_reviews")).toBe(1);
  });

  it("saves manual places without a provider ID", async () => {
    await as(A);
    const manual = { name: "Pop-up", location: "14th St", city: "Washington" };
    const one = await confirm("30000000-0000-0000-0000-000000000003", manual);
    const two = await confirm("30000000-0000-0000-0000-000000000004", manual);
    expect(one).not.toBe(two);
    await expect(
      confirm("30000000-0000-0000-0000-000000000005", {
        ...manual,
        place_provider: "apple",
      }),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("isolates imports and places between accounts", async () => {
    await as(B);
    expect(await count("trove_imports")).toBe(0);
    await expect(confirm(IMPORT, toki)).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      db.query(
        `insert into public.trove_imports(id,owner_id) values(gen_random_uuid(),'${A}')`,
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await db.exec("reset role");
    const place = (
      await db.query<{ id: string }>("select id from public.trove_places")
    ).rows[0].id;
    await as(B);
    await expect(
      db.query(
        "insert into public.trove_imports(id,place_id) values(gen_random_uuid(),$1)",
        [place],
      ),
    ).rejects.toMatchObject({ code: "23503" });
    // The same restaurant is a separate save for each account.
    await confirm("30000000-0000-0000-0000-000000000009", toki);
    expect(await count("trove_places")).toBe(1);
  });

  it("keeps the import when its place is deleted", async () => {
    await as(A);
    await db.query(
      "delete from public.trove_places where provider_place_id='I-TOKI'",
    );
    expect(
      (
        await db.query(
          "select place_id from public.trove_imports where id=$1",
          [IMPORT],
        )
      ).rows,
    ).toEqual([{ place_id: null }]);
  });

  it("refuses anonymous callers", async () => {
    await db.exec(`reset role; set role anon; set "request.jwt.claim.sub"='';`);
    for (const call of [
      "trove_join()",
      "trove_delete_account()",
      `trove_confirm_import('${IMPORT}','{}')`,
    ])
      await expect(db.query(`select public.${call}`)).rejects.toMatchObject({
        code: "42501",
      });
    await expect(
      db.query("select * from public.trove_imports"),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("deletes only the caller's account and data", async () => {
    await as(A);
    await db.query("select public.trove_delete_account()");
    await db.exec("reset role");
    for (const table of ["trove_members", "trove_places", "trove_imports"])
      expect(await count(table)).toBe(1);
    expect((await db.query("select id from auth.users")).rows).toEqual([
      { id: B },
    ]);
  });
});
