import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
const id = (n: number) => `00000000-0000-4000-8000-${n.toString().padStart(12,"0")}`;
const userA = id(1), userB = id(2), memberA = id(3), orgA = id(101), orgB = id(102);
const embedding = JSON.stringify([1, ...Array(1535).fill(0)]);
let db: PGlite;
async function asUser<T>(user: string, run: () => Promise<T>): Promise<T> {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user]);
  try { return await run(); } finally { await db.exec("reset role"); }
}
async function asService<T>(run: () => Promise<T>) {
  await db.exec("set role service_role"); try { return await run(); } finally { await db.exec("reset role"); }
}
async function seedDoc(n: number, org: string, opts: { current?: boolean; status?: string; expired?: boolean; future?: boolean } = {}) {
  const doc = id(n);
  await db.query(`insert into public.documents(id,organization_id,name,kind,storage_path,bytes,family,revision,status,is_current,expires_at,effective_date)
    values ($1,$2,$3,'pdf',$4,1000,'Fixture','1',$5,$6,now() + $7::interval,$8::date)`, [doc, org, `fixture-${n}.pdf`, `${org}/${doc}.pdf`, opts.status || "ready", opts.current ?? true, opts.expired ? "-1 day" : "90 days", opts.future ? "2099-01-01" : "2026-01-01"]);
  await db.query("insert into public.chunks(document_id,organization_id,ordinal,page,locator,content,embedding) values ($1,$2,0,2,'Strona 2',$3,$4::extensions.vector)", [doc,org,`Synthetic organization ${org} document ${n}.`,embedding]);
  await db.query("insert into storage.objects(bucket_id,name) values ('documents',$1)", [`${org}/${doc}.pdf`]);
  return doc;
}
beforeAll(async () => {
  db = new PGlite({ extensions: { vector } });
  // Supabase-owned schemas are emulated; application migration runs unchanged.
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create schema storage; create schema extensions;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    alter table storage.objects enable row level security;
    grant usage on schema public,auth,storage,extensions to authenticated,anon,service_role;
    grant all on storage.objects to authenticated,service_role;
    grant select on storage.objects to anon;
    grant all on storage.buckets to service_role;`);
  await db.exec(await readFile(new URL("../supabase/migrations/202610230001_docpilot.sql", import.meta.url), "utf8"));
  await db.query("insert into auth.users values ($1),($2),($3)", [userA,userB,memberA]);
  await db.query("insert into public.organizations(id,name) values ($1,'Factory A'),($2,'Factory B')", [orgA,orgB]);
  await db.query("insert into public.memberships values ($1,$2,'admin'),($3,$4,'admin'),($1,$5,'member')", [orgA,userA,orgB,userB,memberA]);
  await seedDoc(201,orgA); await seedDoc(202,orgB); await seedDoc(203,orgA,{current:false});
  await seedDoc(204,orgA,{expired:true}); await seedDoc(205,orgA,{status:"indexing"}); await seedDoc(206,orgA,{future:true});
  await db.query("insert into public.audit_events(organization_id,action) values ($1,'fixture'),($2,'fixture')", [orgA,orgB]);
});
afterAll(async () => { if (db) await db.close(); });
describe("Real PostgreSQL RLS + pgvector isolation", () => {
  it("isolates documents, membership and audit reads between organizations", async () => {
    await asUser(userA, async () => {
      const docs = await db.query<{organization_id:string}>("select organization_id from public.documents");
      expect(docs.rows.length).toBe(5); expect(docs.rows.every(r => r.organization_id === orgA)).toBe(true);
      expect((await db.query("select * from public.memberships where organization_id=$1",[orgB])).rows).toEqual([]);
      expect((await db.query("select * from public.audit_events where organization_id=$1",[orgB])).rows).toEqual([]);
    });
    await asUser(userB, async () => expect((await db.query("select * from public.documents")).rows).toHaveLength(1));
  });
  it("search uses actual vectors but cannot search a forged organization", async () => {
    await asUser(userA, async () => {
      const own = await db.query<{document_id:string}>("select * from public.match_chunks($1,$2::extensions.vector,false)", [orgA,embedding]);
      expect(own.rows.map(r=>r.document_id)).toEqual([id(201)]);
      expect((await db.query("select * from public.match_chunks($1,$2::extensions.vector,true)",[orgB,embedding])).rows).toEqual([]);
      expect((await db.query("select * from public.match_chunks($1,$2::extensions.vector,true)",[orgA,embedding])).rows).toHaveLength(2);
    });
  });
  it("storage applies tenant access and hides expired/incomplete files", async () => {
    await asUser(userA, async () => {
      const files = await db.query<{name:string}>("select name from storage.objects");
      expect(files.rows.every(r=>r.name.startsWith(orgA))).toBe(true);
      expect(files.rows.some(r=>r.name.includes(id(204)))).toBe(false);
      expect(files.rows.some(r=>r.name.includes(id(201)))).toBe(true);
    });
    await db.exec("set role anon");
    try { expect((await db.query("select * from storage.objects")).rows).toEqual([]); } finally { await db.exec("reset role"); }
    expect((await db.query<{public:boolean}>("select public from storage.buckets")).rows[0].public).toBe(false);
  });
  it("members cannot upload or view audit records", async () => {
    await asUser(memberA, async () => {
      expect((await db.query("select * from public.audit_events")).rows).toEqual([]);
      await expect(db.query("select public.reserve_document($1,'a.pdf','pdf',100,'A','1',null)",[orgA])).rejects.toThrow("Forbidden");
    });
  });
  it("rejects direct table mutations and privilege escalation", async () => {
    await asUser(userA, async () => {
      await expect(db.query("update public.memberships set role='admin' where user_id=$1",[memberA])).rejects.toThrow("permission denied");
      await expect(db.query("delete from public.documents where id=$1",[id(202)])).rejects.toThrow("permission denied");
      await expect(db.query("select public.claim_document()")).rejects.toThrow("permission denied");
      await expect(db.query("select public.increment_limit('x',100,now())")).rejects.toThrow("permission denied");
      await expect(db.query("insert into storage.objects(bucket_id,name) values ('documents','spoof.pdf')")).rejects.toThrow("row-level security");
      await expect(db.query("select public.reserve_document($1,'a.pdf','pdf',100,'A','1',null)",[orgB])).rejects.toThrow("Forbidden");
    });
  });
  it("composite foreign key prevents cross-tenant index poisoning", async () => {
    await expect(db.query("insert into public.chunks(document_id,organization_id,ordinal,locator,content,embedding) values ($1,$2,9,'x','cross tenant',$3::extensions.vector)",[id(202),orgA,embedding])).rejects.toThrow("foreign key");
  });
  it("enforces the per-user request quota atomically", async () => {
    await asUser(userA, async () => {
      for (let i=0;i<60;i++) await db.query("select public.consume_query_limit($1)",[orgA]);
      await expect(db.query("select public.consume_query_limit($1)",[orgA])).rejects.toThrow("Rate limit exceeded");
      await expect(db.query("select public.consume_query_limit($1)",[orgB])).rejects.toThrow("Forbidden");
    });
  });
  it("creates an organization and administrator membership together", async () => {
    await asUser(userB, async () => {
      const result = await db.query<{id:string}>("select public.create_organization('Factory C') as id");
      const membership = await db.query<{role:string}>("select role from public.memberships where organization_id=$1",[result.rows[0].id]);
      expect(membership.rows[0].role).toBe("admin");
    });
  });
  it("revoking membership removes access to vector search and files", async () => {
    await db.query("delete from public.memberships where user_id=$1",[memberA]);
    await asUser(memberA, async () => {
      expect((await db.query("select * from public.chunks")).rows).toEqual([]);
      expect((await db.query("select * from storage.objects")).rows).toEqual([]);
    });
  });
  it("deletion denies search/storage immediately and cascades the index", async () => {
    await seedDoc(210,orgB);
    await db.query("update public.documents set status='deleting' where id=$1",[id(210)]);
    await asUser(userB, async () => {
      expect((await db.query("select * from public.chunks where document_id=$1",[id(210)])).rows).toEqual([]);
      expect((await db.query("select * from storage.objects where name=$1",[`${orgB}/${id(210)}.pdf`])).rows).toEqual([]);
    });
    await db.query("delete from public.documents where id=$1",[id(210)]);
    expect((await db.query("select * from public.chunks where document_id=$1",[id(210)])).rows).toEqual([]);
  });
  it("worker leases reject stale commits and commit valid chunks atomically", async () => {
    await seedDoc(211,orgB,{status:"queued"});
    const claimed = await asService(() => db.query<{id:string;lease_token:string}>("select * from public.claim_document()"));
    expect(claimed.rows[0].id).toBe(id(211));
    const parts = JSON.stringify([{ ordinal:0,page:1,locator:"Strona 1",content:"Synthetic completed index.",embedding }]);
    await asService(async () => {
      const stale = await db.query<{ok:boolean}>("select public.complete_index($1,$2,1,$3::jsonb) as ok",[id(211),id(999),parts]);
      expect(stale.rows[0].ok).toBe(false);
      const good = await db.query<{ok:boolean}>("select public.complete_index($1,$2,1,$3::jsonb) as ok",[id(211),claimed.rows[0].lease_token,parts]);
      expect(good.rows[0].ok).toBe(true);
    });
    expect((await db.query<{status:string}>("select status from public.documents where id=$1",[id(211)])).rows[0].status).toBe("ready");
    await seedDoc(212,orgB,{status:"queued"});
    const second = await asService(() => db.query<{lease_token:string}>("select * from public.claim_document()"));
    await db.query("update public.documents set status='deleting',lease_token=null where id=$1",[id(212)]);
    const cancelled = await asService(() => db.query<{ok:boolean}>("select public.complete_index($1,$2,1,$3::jsonb) as ok",[id(212),second.rows[0].lease_token,parts]));
    expect(cancelled.rows[0].ok).toBe(false);
  });
  it("retention queues expired files and removes old audit data", async () => {
    await db.query("insert into public.audit_events(organization_id,action,created_at) values ($1,'old',now()-interval '91 days')",[orgA]);
    await asService(()=>db.query("select public.maintenance()"));
    expect((await db.query<{status:string}>("select status from public.documents where id=$1",[id(204)])).rows[0].status).toBe("deleting");
    expect((await db.query("select * from public.audit_events where action='old'")).rows).toEqual([]);
  });
});
