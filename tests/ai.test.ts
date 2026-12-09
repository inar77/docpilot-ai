import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ parse: vi.fn(), embeddings: vi.fn() }));
vi.mock("openai", () => ({ default: class { responses = { parse: mocks.parse }; embeddings = { create: mocks.embeddings }; } }));
import { generateAnswer, embed } from "../src/lib/ai";
import type { Source } from "../src/lib/types";
const source: Source = { id:"c1",document_id:"d1",name:"fixture.pdf",page:1,locator:"Strona 1",revision:"1",is_current:true,effective_date:null,similarity:1,content:"Fikcyjny parametr opisano na stronie 1. Wartości nie podano." };
const candidate = { status:"answered",claims:[{text:"Parametr opisano na stronie 1.",citations:[{source_id:"c1",quote:"Fikcyjny parametr opisano na stronie 1."}]}] };
beforeEach(()=> { vi.clearAllMocks(); vi.stubEnv("OPENAI_API_KEY","synthetic-test-value"); });
describe("AI pipeline with controlled provider responses (no live model)",()=> {
  it("requires both source binding and the separate semantic review",async()=> {
    mocks.parse.mockResolvedValueOnce({status:"completed",output_parsed:candidate}).mockResolvedValueOnce({status:"completed",output_parsed:{supported:[true],conflicts_reported:true}});
    const answer = await generateAnswer("Gdzie opisano parametr?",[source]);
    expect(answer.status).toBe("answered"); expect(mocks.parse).toHaveBeenCalledTimes(2);
    for (const [request] of mocks.parse.mock.calls) { expect(request.store).toBe(false); expect(request.tools).toBeUndefined(); }
  });
  it("suppresses an answer rejected by the semantic reviewer",async()=> {
    mocks.parse.mockResolvedValueOnce({status:"completed",output_parsed:candidate}).mockResolvedValueOnce({status:"completed",output_parsed:{supported:[false],conflicts_reported:true}});
    expect((await generateAnswer("Parametr?",[source])).status).toBe("not_found");
  });
  it("does not call the model with no retrieved evidence",async()=> {
    expect((await generateAnswer("Parametr?",[])).status).toBe("not_found"); expect(mocks.parse).not.toHaveBeenCalled();
  });
  it("does not run semantic verification on a nonexistent quote",async()=> {
    mocks.parse.mockResolvedValueOnce({status:"completed",output_parsed:{...candidate,claims:[{text:"Zmyślona nastawa",citations:[{source_id:"c1",quote:"Ustaw wartość na 99 sekund."}]}]}});
    expect((await generateAnswer("Parametr?",[source])).status).toBe("not_found"); expect(mocks.parse).toHaveBeenCalledTimes(1);
  });
  it("refusal or truncated output fails closed",async()=> {
    mocks.parse.mockResolvedValueOnce({status:"completed",output_parsed:null});
    expect((await generateAnswer("Parametr?",[source])).status).toBe("not_found");
    mocks.parse.mockResolvedValueOnce({status:"incomplete",output_parsed:candidate});
    expect((await generateAnswer("Parametr?",[source])).status).toBe("not_found");
  });
  it("rejects incompatible embedding dimensions",async()=> {
    mocks.embeddings.mockResolvedValueOnce({data:[{index:0,embedding:[1,0,0]}]});
    await expect(embed(["Synthetic fixture"])).rejects.toThrow("INVALID_EMBEDDING");
  });
});
