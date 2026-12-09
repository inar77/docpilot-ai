"use client";
import { useEffect, useMemo, useState } from "react";
import { fold } from "@/lib/keyword-search";
import { MIN_LIBRARY_QUERY } from "@/lib/content-search";
import { demoContentSearch } from "@/lib/demo";
import type { ContentHit, ContentMatch, ContentSearch, DocumentRecord } from "@/lib/types";

export type ContentSearchState = { active: boolean; loading: boolean; error: string; result: ContentSearch | null; byDocument: Map<string, ContentMatch> };
const plain = (value: string) => fold(value).replace(/[^a-z0-9]+/g, " ").trim();

/** Name filter that ignores case, Polish diacritics and separators: "lista przeglądów" finds Lista_przegladow_DEMO.docx. */
export function nameMatches(document: DocumentRecord, query: string): boolean {
  const wanted = plain(query);
  return !wanted || plain(`${document.name} ${document.family}`).includes(wanted);
}

export const hitLocation = (hit: ContentHit) => hit.page ? `s. ${hit.page}` : hit.locator;

/**
 * Search in the text of the library's ready documents (current and archived): in the browser over the synthetic
 * files in the demo, through /api/search (database candidates, same ranking) in a company workspace.
 */
export function useContentSearch(query: string, documents: DocumentRecord[], demo: boolean, organizationId?: string): ContentSearchState {
  const text = query.trim();
  const active = text.length >= MIN_LIBRARY_QUERY;
  const ready = documents.filter(d => d.status === "ready");
  const readyKey = ready.map(d => `${d.id}:${d.is_current ? 1 : 0}`).join(",");
  const key = `${organizationId}|${readyKey}|${text}`;
  // readyKey stands for `ready`: the search reruns when a document is removed or archived, not on every render.
  const demoResult = useMemo(() => demo && active ? demoContentSearch(text, ready) : null, [demo, active, text, readyKey]);
  const [live, setLive] = useState<{ key: string; result: ContentSearch | null; error: string }>({ key: "", result: null, error: "" });
  useEffect(() => {
    if (demo || !active || !organizationId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?organizationId=${encodeURIComponent(organizationId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: text }), signal: controller.signal, cache: "no-store" })
        .then(async response => {
          const body = await response.json();
          if (!response.ok) throw new Error(body.error || "Wyszukiwanie w treści jest chwilowo niedostępne.");
          setLive({ key, result: body as ContentSearch, error: "" });
        })
        .catch(error => { if (!controller.signal.aborted) setLive({ key, result: null, error: error instanceof Error ? error.message : "Wyszukiwanie w treści jest chwilowo niedostępne." }); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [demo, active, organizationId, text, key]);

  const settled = demo || live.key === key;
  const result = !active ? null : demo ? demoResult : settled ? live.result : null;
  const byDocument = useMemo(() => new Map(result?.documents.map(match => [match.document_id, match]) ?? []), [result]);
  return { active, loading: active && !settled, error: active && !demo && settled ? live.error : "", result, byDocument };
}
