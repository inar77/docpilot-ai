import type { Snippet } from "@/lib/keyword-search";

/**
 * A fragment of a document with the query's words and codes marked. Ellipses show that the page goes on.
 * With `lines`, line breaks stay (table rows); otherwise all whitespace collapses into single spaces.
 * Marked words that stand next to each other share one mark, as one stroke of a highlighter would.
 */
export function Highlighted({ snippet, lines = false, className }: { snippet: Snippet; lines?: boolean; className?: string }) {
  const clean = (text: string) => lines ? text.replace(/[ \t]*\n\s*/g, "\n") : text.replace(/\s+/g, " ");
  const space = lines ? /^[ \t]+$/ : /^\s+$/;
  const strokes: { start: number; end: number }[] = [];
  for (const { start, end } of snippet.highlights) {
    const last = strokes[strokes.length - 1];
    if (last && (start <= last.end || space.test(snippet.text.slice(last.end, start)))) last.end = Math.max(last.end, end);
    else strokes.push({ start, end });
  }
  const parts: React.ReactNode[] = [];
  let at = 0;
  strokes.forEach((highlight, i) => {
    if (highlight.start > at) parts.push(clean(snippet.text.slice(at, highlight.start)));
    parts.push(<mark key={i}>{clean(snippet.text.slice(highlight.start, highlight.end))}</mark>);
    at = highlight.end;
  });
  if (at < snippet.text.length) parts.push(clean(snippet.text.slice(at)));
  return <span className={`highlighted${lines ? " lines" : ""}${className ? ` ${className}` : ""}`}>{snippet.truncatedStart && "… "}{parts}{snippet.truncatedEnd && " …"}</span>;
}
