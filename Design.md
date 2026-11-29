# Design.md

This file documents every feature of the Mise en Brand Hub. Update it when a feature changes.
Each feature lives in its own file, and each file starts with a comment that explains it.

## Product in one line

The Hub turns a brand into a living system. People shape it, and agents use it. Figma is the source of truth.

## Features

| Feature | File | Status |
|---|---|---|
| Environment variables | `lib/env.ts` | Done |
| HTTP helper (fetch, timeout, safe errors) | `lib/http.ts` | Done |
| ClickHouse client (30 s timeout for wake-up) | `lib/clickhouse.ts` | Done |
| Model config (all Gemini names and settings) | `lib/config/models.ts` | Done |
| ClickHouse tables | `lib/db/schema.ts` | Done |
| Health check | `app/api/health/route.ts` | Done |
| Database setup | `app/api/setup/route.ts` | Done |
| Fonts (Geist, self-hosted) | `app/layout.tsx`, `app/fonts/` | Done |
| Icons (Phosphor Regular, SVG paths) | `components/icons.tsx` | Done |
| Hub shell and sidebar | `app/(hub)/layout.tsx`, `components/sidebar.tsx` | Done |
| Page header and empty state | `components/page-header.tsx` | Done |
| Start screen | `app/(hub)/page.tsx`, `components/start-form.tsx` | Done |
| Phone navigation (menu drawer) | `components/mobile-nav.tsx` | Done |
| Figma reader (names → brand items, gaps, limits, variants, 10/10 examples) | `lib/figma/read.ts` | Done |
| Brand store (new row per change, latest row wins) | `lib/db/brand.ts` | Done |
| Gemini client (retry with fallback, log every call) | `lib/gemini.ts` | Done |
| Import a brand | `app/api/import/route.ts` | Done |
| Read a brand | `app/api/brand/route.ts` | Done |
| Review actions | `app/api/items/route.ts` | Done |
| Approve a brand | `app/api/approve/route.ts` | Done |
| Suggest a fix (Gemini) | `app/api/suggest/route.ts` | Done |
| Sidebar data (Needs you, Recents) | `app/api/sidebar/route.ts` | Done |
| Review screen | `components/review/review-screen.tsx` | Done |
| Brand screen | `components/brand/brand-screen.tsx` | Done |
| Studio spec (layouts, slots, limits, backgrounds) | `lib/studio/spec.ts` | Done |
| Post checks (9 code checks, shared by server and browser) | `lib/studio/checks.ts` | Done |
| Studio context (formats from 10/10 examples, variants, limits, assets) | `lib/studio/context.ts` | Done |
| Write a post (shared by the Studio and the Without / With test; one auto-fix pass) | `lib/studio/write.ts` | Done |
| Write or change a post (saved to ClickHouse) | `app/api/studio/draft/route.ts` | Done |
| Open a past post | `app/api/studio/post/route.ts` | Done |
| Record an export | `app/api/studio/export/route.ts` | Done |
| Figma image proxy (logo SVG, object PNG) | `app/api/figma/image/route.ts` | Done |
| Post renderer (layout/checklist, layout/object, to the Figma spec) | `components/studio/post.tsx` | Done |
| Studio screen | `components/studio/studio-screen.tsx` | Done |
| Post store (recent posts, check runs) | `lib/db/posts.ts` | Done |
| Quality data and screen | `app/api/quality/route.ts`, `components/quality/quality-screen.tsx` | Done |
| Post fonts (Marcellus, Inter, Instrument Serif; self-hosted for the PNG) | `public/fonts/post/` | Done |
| Current brand (cookie) and brand switcher | `lib/current-brand.ts`, `app/api/brands/route.ts`, `components/sidebar.tsx` | Done |
| Website reader (Tavily text, HTML and CSS, Gemini draft) | `lib/website/read.ts` | Done |
| Logo upload in Review (website mode) | `lib/db/brand.ts` (upload action), `components/review/review-screen.tsx` | Done |
| Gemini image generation and image review | `lib/gemini.ts` | Done |
| Templates spec, checks, context | `lib/templates/` | Done |
| Template image (generate + review for people and text) | `app/api/templates/image/route.ts` | Done |
| Template runs saved to ClickHouse | `app/api/templates/save/route.ts` | Done |
| Template renderers (T1 LinkedIn banner, T2 Country launch, T3 Event speaker) | `components/templates/template-art.tsx` | Done |
| Templates screen | `components/templates/templates-screen.tsx` | Done |
| Speaker photo edit (Gemini: white background, black and white; never stored) | `app/api/templates/photo/route.ts` | Done |
| Speaker photo cut-out (browser canvas, no package) | `lib/templates/photo.ts` | Done |
| Without / With test (5 plain Gemini posts vs 5 Hub posts, same 9 checks, saved to `compare_runs`) | `app/api/quality/compare/route.ts`, `components/quality/compare.tsx` | Done |
| Brand doors: rules.json, agents.md, llms.txt, task context, check_output (shared) | `lib/doors/pack.ts` | Done |
| Brand files for agents | `app/api/doors/[file]/route.ts` | Done |
| MCP server (get_brand_context, check_output; read only, no SDK) | `app/api/mcp/route.ts` | Done |
| Agents screen ("Use this brand in any agent") | `app/(hub)/agents/page.tsx`, `components/agents/agents-screen.tsx` | Done |
| Gap loop: text draft for a format with no template, Gap inbox, MCP report_gap | `lib/db/gaps.ts`, `app/api/gaps/route.ts`, `components/quality/gaps.tsx`, Studio pick step | Done |
| Agent log (every MCP call, live on the Agents page) | `lib/db/agent-calls.ts`, `app/api/agents/log/route.ts` | Done |
| Wake the database (sidebar button) | `app/api/wake/route.ts`, `components/sidebar.tsx` | Done |
| Governance: owners per brand area, "Ping in Slack" preview (no message is sent yet) | `lib/config/owners.ts`, `components/ping-owner.tsx` | Preview |
| Model review against 10/10 examples | Not built | Stretch, cut |

## Data rule

ClickHouse is built for adding rows, not for editing them. Every change is a new row with `changed_at`.
The app reads the latest row per id with `ORDER BY changed_at DESC LIMIT 1 BY <id>`.
The older rows are the history.

## Guardrails

- Figma is the source of truth. The Hub reads components and frames by name (`post/...`, `layout/...`, `Swatch / ...`, `Sample / ...`, `logo / ...`, `Hub / ...`).
- The Studio only offers a format when it has a 10/10 example in Figma. Other formats are shown greyed out.
- Versions come from component variants, for example `post/frame` Background: Base, Raised, Ink.
- Slot limits come from the component descriptions.

## Look

- Layout: one sidebar (New post, nav, Needs you, Recents). The post opens as a closable right panel.
- Neutral set: Tailwind neutral. Primary #0099ff. AI violet #7b61ff. Success #00a85a.
- Font: Switzer, then Geist, then the system font. Icons: Phosphor Regular, copied as SVG (no icon package).
- Spacing: 8 px grid. 24 px between sections, 16 px between cards.

### Text levels

| Level | Color | Use |
|---|---|---|
| Ink | #171717 | What you read and act on: titles, values, typed text, agent answers |
| Sub | #525252 | Supporting text: item values, row text, nav items |
| Mute | #737373 | Meta and labels: card labels, descriptions, timestamps |
| Faint | #a3a3a3 | Hints only: placeholders, shortcuts, "Worked for 2.3 s" |

## Gemini rules

- Call Gemini only on a user action. No loops.
- On a 503, retry once with the fallback model from `lib/config/models.ts`.
- Log every call in `model_calls` (model, prompt, settings, text output). Never log image data.

## Studio checks

| Check | Rule | Source |
|---|---|---|
| Word rules | No "maid", "sorted", "Sorter", "insured" | Voice > Word rules |
| No em dashes | Use a full stop or a colon | Voice > Word rules |
| Approved claims only | No "the safest", "100%", guarantees, money amounts, discounts, training days | Voice > Claims not allowed |
| Figma limits | Characters, words and rows per slot | Component descriptions |
| CTA | "getsoorted.com" only, no verb | post/cta |
| Highlight | Max 1, on the answer, never on the question | Voice > Rules > Highlights |
| Contrast | Text against the background, WCAG ratio, min 4.5:1 | Colors > Contrast pairs |
| Images | Approved object from Figma; no AI people | Assets rules |
| Brand type | Marcellus and Inter only | Typography |
