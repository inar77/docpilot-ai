# DocPilot AI

This is a standalone application. Do not change or import from the adjacent NAVIG/pathfinder-new repository.

Use synthetic documents for tests and prototypes. Never include service credentials or real customer documents in source control. Preserve database RLS and backend authorization together. Do not invent DOCX page numbers. UI demo behavior must remain explicitly labeled and separate from real API access.

Run `npm test`, `npm run typecheck`, and `npm run build` for backend/security changes. Browser checks use `npm run test:browser`. Live model evaluations require a configured API key and are separate from deterministic tests. Report the difference between local tests and verification against real Supabase/AI.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
