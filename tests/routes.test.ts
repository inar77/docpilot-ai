import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Answer, ContentSearch, KeywordRow, Source } from "../src/lib/types";

// Route handlers with a fake Supabase client and a fake model: this checks the wiring (RPC arguments, refusals,
// response shape), not PostgreSQL itself (tests/database.test.ts) or a live model (npm run eval:live).
const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), embed: vi.fn(), generateAnswer: vi.fn(), audit: vi.fn(), member: true as boolean,
  documents: [] as { id: string; is_current: boolean; revision: string; effective_date: string | null }[]
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai", () => ({ embed: mocks.embed, generateAnswer: mocks.generateAnswer }));
vi.mock("@/lib/server/supabase", () => {
  const table = (name: string) => {
    let ids: string[] = [];
    const result = () => name === "memberships" ? { data: mocks.member ? { role: "member" } : null, error: mocks.member ? null : { message: "not found" } }
      : name === "chunks" ? { data: ids.map(id => ({ id })), error: null }
      : { data: mocks.documents.filter(doc => ids.includes(doc.id)), error: null };
    const query = {
      select: () => query, eq: () => query,
      in: (_column: string, values: string[]) => { ids = values; return query; },
      single: async () => result(), maybeSingle: async () => result(),
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject)
    };
    return query;
  };
  const db = { auth: { getUser: async () => ({ data: { user: { id: "user-1" } }, error: null }) }, from: table, rpc: mocks.rpc };
  return { configured: () => true, sessionClient: async () => db, adminClient: () => ({ from: () => ({ insert: async (row: unknown) => { mocks.audit(row); return { error: null }; } }) }) };
});
import { POST as ask } from "../src/app/api/ask/route";
import { POST as search } from "../src/app/api/search/route";

const ORG = "11111111-1111-4111-8111-111111111111";
const row = (id: string, content: string, page: number): KeywordRow => ({ id, document_id: "doc-1", name: "SYNTHETIC_DRIVE.pdf", page, locator: `Strona ${page}`, content, revision: "3", effective_date: "2026-01-01", is_current: true });
const f0012 = row("c-138", "F0012 Przekroczenie prądu podczas przyspieszania. Wydłuż czas ACC.", 138);
const f0021 = row("c-140", "F0021 Doziemienie na wyjściu napędu. Sprawdź izolację kabla silnika.", 140);
const vector = (item: KeywordRow, similarity: number): Source => ({ ...item, similarity });
const askRequest = (question: string) => new Request(`http://localhost:3200/api/ask?organizationId=${ORG}`, {
  method: "POST", headers: { origin: "http://localhost:3200", "content-type": "application/json" }, body: JSON.stringify({ question })
});
const rpcCalls = (name: string) => mocks.rpc.mock.calls.filter(([called]) => called === name).map(([, args]) => args);
function database(keyword: KeywordRow[], semantic: Source[]) {
  mocks.rpc.mockImplementation(async (name: string) => ({ keyword_chunks: { data: keyword, error: null }, match_chunks: { data: semantic, error: null } } as Record<string, unknown>)[name] ?? { data: null, error: null });
}

beforeEach(() => {
  vi.clearAllMocks(); mocks.member = true;
  mocks.documents = [{ id: "doc-1", is_current: true, revision: "3", effective_date: "2026-01-01" }];
  vi.stubEnv("OPENAI_API_KEY", "synthetic-test-value"); vi.stubEnv("APP_ORIGIN", "");
  mocks.embed.mockResolvedValue([[0.1, 0.2]]);
});

describe("POST /api/ask: hybrid retrieval wiring", () => {
  it("asks the database for the exact code and gives the model the chunk with that code first", async () => {
    database([f0012], [vector(f0021, 0.83), vector(f0012, 0.79)]);
    const answered: Answer = { status: "answered", mode: "live", notice: "", claims: [{ text: "F0012 to przekroczenie prądu.", citations: [{ source_id: "c-138", quote: "F0012 Przekroczenie prądu podczas przyspieszania." }] }], sources: [vector(f0012, 0.79)] };
    mocks.generateAnswer.mockResolvedValue(answered);
    const response = await ask(askRequest("Co oznacza błąd F0012?"));
    expect(response.status).toBe(200);
    expect((await response.json()).status).toBe("answered");
    const [keywordArgs] = rpcCalls("keyword_chunks");
    expect(keywordArgs).toMatchObject({ org: ORG, include_archived: false, max_rows: 200 });
    expect(keywordArgs.code_keys).toContain("f12");
    const [question, sources] = mocks.generateAnswer.mock.calls[0] as [string, Source[]];
    expect(question).toBe("Co oznacza błąd F0012?");
    expect(sources.map(source => source.id)).toEqual(["c-138", "c-140"]);
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "question.answered" }));
  });

  it("refuses a code that no document contains without calling the model", async () => {
    database([], [vector(f0021, 0.8), vector(f0012, 0.78)]);
    const response = await ask(askRequest("Co oznacza błąd F0099?"));
    const answer = await response.json() as Answer;
    expect(answer.status).toBe("not_found");
    expect(answer.notice).toContain("F0099");
    expect(mocks.generateAnswer).not.toHaveBeenCalled();
  });

  it("still answers questions without codes from vectors alone", async () => {
    database([], [vector(f0012, 0.7)]);
    mocks.generateAnswer.mockResolvedValue({ status: "not_found", mode: "live", notice: "", claims: [], sources: [] } satisfies Answer);
    await ask(askRequest("Jak łagodniej rozpędzać silnik?"));
    expect((mocks.generateAnswer.mock.calls[0][1] as Source[]).map(source => source.id)).toEqual(["c-138"]);
  });
});

describe("POST /api/search: library search in document text", () => {
  const get = (query: string, origin = "http://localhost:3200") => search(new Request(`http://localhost:3200/api/search?organizationId=${ORG}`, {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ query })
  }));

  it("counts the query, searches current and archived versions and returns highlighted fragments", async () => {
    database([f0012, row("c-12", "Tabela kodów: F12 opisano w rozdziale 9.", 12)], []);
    const response = await get("F0012");
    expect(response.status).toBe(200);
    const result = await response.json() as ContentSearch;
    expect(rpcCalls("consume_search_limit")).toEqual([{ org: ORG }]);
    expect(rpcCalls("keyword_chunks")[0]).toMatchObject({ include_archived: true, max_rows: 300 });
    expect(result.documents).toHaveLength(1);
    expect(result.documents[0].hits[0]).toMatchObject({ chunk_id: "c-138", page: 138 });
    const { text, highlights } = result.documents[0].hits[0].snippet;
    expect(highlights.map(h => text.slice(h.start, h.end))).toContain("F0012");
    expect(result.missingCodes).toEqual([]);
  });

  it("reports a missing code and spends no database call on a query without searchable terms", async () => {
    database([], []);
    expect((await (await get("F0099")).json() as ContentSearch).missingCodes).toEqual(["F0099"]);
    mocks.rpc.mockClear();
    expect((await (await get("??")).json() as ContentSearch).documents).toEqual([]);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects other origins, non-members and too short queries", async () => {
    expect((await get("F0012", "https://attacker.invalid")).status).toBe(403);
    mocks.member = false;
    expect((await get("F0012")).status).toBe(403);
    mocks.member = true;
    expect((await get("F")).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
