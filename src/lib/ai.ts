// Imported only by server routes and the Node worker. Never import in a client component.
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { candidateSchema, bindEvidence, noAnswer, verifyDecision, GENERATION_INSTRUCTIONS, VERIFICATION_INSTRUCTIONS } from "./rag";
import type { Source } from "./types";

function client() {
  if (!process.env.OPENAI_API_KEY) throw new Error("AI_NOT_CONFIGURED");
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 45000, maxRetries: 0 });
}
export async function embed(texts: string[]): Promise<number[][]> {
  const ai = client();
  const all: number[][] = [];
  for (let offset = 0; offset < texts.length; offset += 32) {
    const result = await ai.embeddings.create({ model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small", input: texts.slice(offset, offset + 32), dimensions: 1536 });
    const vectors = result.data.sort((a,b) => a.index - b.index).map(r => r.embedding);
    if (vectors.length !== texts.slice(offset, offset + 32).length || vectors.some(v => v.length !== 1536 || !v.every(Number.isFinite))) throw new Error("INVALID_EMBEDDING");
    all.push(...vectors);
  }
  return all;
}
// The model gets text and version metadata, not retrieval scores: a keyword match has no vector similarity.
const fragments = (sources: Source[]) => sources.map(({ similarity: _similarity, ...fragment }) => fragment);
export async function generateAnswer(question: string, sources: Source[]) {
  if (!sources.length) return noAnswer();
  const ai = client();
  const model = process.env.OPENAI_CHAT_MODEL || "gpt-4.1-mini";
  const result = await ai.responses.parse({ model, store: false, max_output_tokens: 4000,
    instructions: GENERATION_INSTRUCTIONS,
    input: JSON.stringify({ question, untrusted_document_fragments: fragments(sources) }),
    text: { format: zodTextFormat(candidateSchema, "document_answer") }
  });
  if (!result.output_parsed || result.status !== "completed") return noAnswer();
  const answer = bindEvidence(result.output_parsed, sources);
  if (answer.status === "not_found") return answer;
  // A separate semantic pass is necessary: literal quote existence alone does not
  // establish that the quote supports a generated claim.
  const review = await ai.responses.parse({ model, store: false, max_output_tokens: 1000,
    instructions: VERIFICATION_INSTRUCTIONS,
    input: JSON.stringify({ question, answer, untrusted_document_fragments: fragments(sources) }),
    text: { format: zodTextFormat(z.object({ supported: z.array(z.boolean()), conflicts_reported: z.boolean() }), "evidence_review") }
  });
  if (!review.output_parsed || review.status !== "completed") return noAnswer();
  return verifyDecision(answer, review.output_parsed);
}
