import type { Snippet } from "@/lib/keyword-search";

/**
 * A fragment of a document with the query's words and codes marked. Ellipses show that the page goes on.
 * With `lines`, line breaks stay (table rows); otherwise all whitespace collapses into single spaces.
 */
export function Highlighted({ snippet, lines = false, className }: { snippet: Snippet; lines?: boolean; className?: string }) {
  const clean = (text: string) => lines ? text.replace(/[ \t]*\n\s*/g, "\n") : text.replace(/\s+/g, " ");
  const parts: React.ReactNode[] = [];
  let at = 0;
  snippet.highlights.forEach((highlight, i) => {
    if (highlight.start > at) parts.push(clean(snippet.text.slice(at, highlight.start)));
    parts.push(<mark key={i}>{clean(snippet.text.slice(highlight.start, highlight.end))}</mark>);
    at = highlight.end;
  });
  if (at < snippet.text.length) parts.push(clean(snippet.text.slice(at)));
  return <span className={`highlighted${lines ? " lines" : ""}${className ? ` ${className}` : ""}`}>{snippet.truncatedStart && "… "}{parts}{snippet.truncatedEnd && " …"}</span>;
}
