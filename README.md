# Mise en Brand Hub

Brand as Software hub. Hackathon project by Mise en Brand (Big Berlin Hack, "Brand as Software" track by Qontext).

The Hub turns a brand into a living system that people shape and agents use.
Give it a Figma file or a website. It finds the brand, you decide what is right, and then agents make on-brand posts and images. Every output is checked against the brand rules before export.

Inspired by Paul Jun's "Brand as Software" essay (Ramp).

- **Live app:** https://mise-en-brand-hub.vercel.app
- **Demo video:** https://www.loom.com/share/a0ca7487acba404e827fa4989380a19d
- **Repo:** https://github.com/yxsxy/mise-en-brand-hub

## Test inputs

| Mode | Input | What you get |
|---|---|---|
| Figma | The getSoorted Brand Hub file: https://www.figma.com/design/8dmqXQA9f54oA8JhJSQzkr/getSoorted-Brand-Hub | 112 brand items, Instagram posts in the Studio (only formats with a 10/10 example in Figma) |
| Website | https://qontext.ai/ | A drafted brand from the site, then 3 templates: LinkedIn banner, Country launch, Event speaker |

## Demo path (2 minutes)

1. **Start:** tap "Show me an example brand" (getSoorted, Figma mode).
2. **Review:** every item is labeled explicit, inferred or confirmed. Tap Correct, Wrong or Edit. Approve the brand.
3. **Studio:** pick a pillar with a 10/10 example. The Hub writes the post inside the Figma limits, runs 9 checks, and fixes what it can. Export the PNG.
4. **Website mode:** paste https://qontext.ai/. Review the drafted brand, upload the logo, approve. Make the LinkedIn banner, the Country launch (France) and the Event speaker card.
5. **Quality → Without / With:** the same request, 5 posts from plain Gemini and 5 from the Hub, the same 9 checks on all 10.
6. **Gap loop:** in the Studio, ask for a format with no template, for example "LinkedIn carousel about laundry". The Hub writes a text draft in the brand voice, marks it "no template", and files it in Quality → Gaps for a designer. Outside agents file gaps with the MCP tool `report_gap`.
7. **Governance:** each gap has "Ping … in Slack". It routes the issue to the owner of that brand area (Agents → Who owns what) and shows the Slack message. Today it is a preview; sending with the Slack API and a Notion brand changelog come next.
8. **Agents:** the brand as software. Copy the MCP URL into Claude (Settings → Connectors → Add custom connector). Ask Claude for a getSoorted post: it calls `get_brand_context`, writes the post, then calls `check_output` and fixes what fails.

## Use the brand in any agent

| Door | URL |
|---|---|
| MCP server (tools `get_brand_context`, `check_output`, `report_gap`) | `https://mise-en-brand-hub.vercel.app/api/mcp?brand=getsoorted` |
| `agents.md` | `https://mise-en-brand-hub.vercel.app/api/doors/agents.md?brand=getsoorted` |
| `rules.json` | `https://mise-en-brand-hub.vercel.app/api/doors/rules.json?brand=getsoorted` |
| `llms.txt` | `https://mise-en-brand-hub.vercel.app/api/doors/llms.txt?brand=getsoorted` |

All doors are read live from ClickHouse. A rule changed in Review or Figma reaches every agent at once. The MCP server never changes the brand rules (`report_gap` only adds a request for a designer): Streamable HTTP, stateless JSON-RPC, no SDK.

## Screenshots

| Studio | Qontext templates | Without / With |
|---|---|---|
| ![Studio: a getSoorted post, 9 of 9 checks](docs/studio.png) | ![Qontext: Country launch, 7 of 7 checks](docs/qontext.png) | ![Without the Hub 0/5, with the Hub 5/5](docs/without-with.png) |

## Partner technologies

| Partner | What it does in the app |
|---|---|
| **Google Gemini** | Drafts the brand from a website, writes and fixes posts, makes template images, edits speaker photos (background off, black and white), and reviews images for people and text. |
| **Tavily** | Reads the website (Extract API) when a brand has no design system yet. |
| **ClickHouse** | Stores every brand, item, review action, post, check result, Gemini call and Without / With run as new rows, so the full history stays. |
| **Aikido** | Scans the public repo for vulnerabilities, secrets and risky packages. |

Also used: **Figma REST API** (the brand source of truth) and **Vercel** (hosting, a preview link for every push).

### Aikido scan

Aikido scan of `main` on Sunday 29 November 2026: **0 open issues**. `npm audit` on the runtime packages also reports 0 vulnerabilities.

![Aikido: mise-en-brand-hub, 0 issues on main](docs/aikido.png)

## Stack

| Part | Tool | Why |
|---|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 | Web app and API routes in one repo |
| Hosting | Vercel (region `fra1`) | Preview link for every push |
| AI model | Google Gemini REST (`gemini-3-flash-preview`, `gemini-3.1-flash-image`, with stable fallbacks) | Extraction, copy, image generation, photo editing, image review |
| Website read | Tavily REST | Reads a website when a brand has no system yet |
| Data | ClickHouse Cloud (HTTPS interface) | Append-only history of everything |
| Brand source | Figma REST API | Reads the brand file by component and frame names |
| PNG export | `html-to-image` | Turns the post or template HTML into a PNG in the browser |
| Icons | Phosphor (Regular), as inline SVG paths | No icon package |
| Fonts | Geist (UI), Inter, Marcellus, Instrument Serif (posts), self-hosted | No font service at runtime |
| Security | Aikido | Repo scan |

**Few packages on purpose.** The app has 4 runtime packages: `next`, `react`, `react-dom` and `html-to-image`. Every API is called with plain `fetch`, with no SDKs. Background removal for speaker photos uses Gemini image editing plus a canvas step, with no extra package.

## Setup

1. Clone the repo and install:
   ```bash
   git clone https://github.com/yxsxy/mise-en-brand-hub
   cd mise-en-brand-hub
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your own values. Never commit `.env.local`.

   | Variable | Where to get it |
   |---|---|
   | `GEMINI_API_KEY` | https://aistudio.google.com/apikey |
   | `TAVILY_API_KEY` | https://app.tavily.com |
   | `CLICKHOUSE_URL`, `CLICKHOUSE_USER`, `CLICKHOUSE_PASSWORD` | ClickHouse Cloud → your service → Connect → HTTPS |
   | `CLICKHOUSE_DATABASE` | Optional. Default: `mise` |
   | `FIGMA_TOKEN` | Figma → Settings → Security → Personal access tokens (file content: read) |
   | `FIGMA_FILE_KEY` | The key in your Figma file URL |
3. Run `npm run dev`, then open `http://localhost:3000`.
4. Open `/api/setup` once. It creates the ClickHouse tables.
5. Open `/api/health`. Every check must say `"ok": true`.

On Vercel, add the same variables under Project → Settings → Environment Variables, then redeploy. In ClickHouse Cloud, allow access from anywhere (Settings → IP Access List), because Vercel has no fixed IP.

### Use your own Gemini key

The hackathon Google project is deleted after the event. To use your own key:

1. Create a key at https://aistudio.google.com/apikey.
2. Set `GEMINI_API_KEY` in `.env.local` (local) or in Vercel under Project → Settings → Environment Variables.
3. Open `/api/health`. It lists the models your key can use. If a model in `lib/config/models.ts` is not available, change the name there. All model names and settings live in that one file.

## API routes

All routes are in `app/api`. Each file starts with a comment that explains the feature.

| Route | What it does |
|---|---|
| `GET /api/health` | Checks Gemini, Tavily, ClickHouse and the Figma file. Lists the Gemini models your key can use. |
| `GET /api/setup` | Creates the ClickHouse database and tables. Safe to run again. |
| `POST /api/import` | Reads a brand from a Figma file or a website URL and saves the items. Sets it as the current brand. |
| `GET /api/brand` | The latest brand row, its items and its history. |
| `GET, POST /api/brands` | Lists every brand, or switches the current brand. |
| `POST /api/items` | Review actions: confirm, wrong, edit, undo, upload (logo), confirm all explicit. |
| `POST /api/suggest` | Gemini suggests a fix for one item. |
| `POST /api/approve` | Approves the brand. |
| `GET /api/sidebar` | The next setup step, open decisions and recent posts. |
| `GET /api/figma/image` | Figma image proxy (SVG or PNG), cached. |
| `GET /api/studio/context` | What the Studio may offer: formats with a 10/10 example, backgrounds, limits, assets. |
| `POST /api/studio/draft` | Writes or changes a post, runs the 9 checks, fixes once, saves the result. |
| `GET /api/studio/post` | Opens a past post. |
| `POST /api/studio/export` | Marks a post as exported. |
| `GET /api/templates/context` | Website mode: colors, short lines and the logo of the current brand. |
| `POST /api/templates/image` | Gemini makes a template image, then reviews it for people and text. |
| `POST /api/templates/photo` | Gemini edits an uploaded speaker photo. The photo is never stored. |
| `POST /api/templates/save` | Saves a template run and its check results. |
| `GET /api/quality` | Every check run and post, for the Quality page. |
| `GET, POST /api/quality/compare` | The Without / With test: 5 plain Gemini posts and 5 Hub posts, the same 9 checks. |
| `GET /api/doors/{rules.json, agents.md, llms.txt}` | Brand files for agents, made live from the approved brand. |
| `POST /api/mcp` | MCP server with `get_brand_context(task)`, `check_output(post)` and `report_gap(request)`. |
| `GET /api/agents/log` | The latest MCP tool calls for a brand (the live agent log on the Agents page). |
| `POST /api/wake` | Wakes the ClickHouse database before a demo. |
| `GET, POST /api/gaps` | The Gap inbox: list gaps, file a gap with a text draft, mark a gap done. |

## Data

ClickHouse, database `mise`. Rule: never update a row. Every change is a new row with a time. The current state is the latest row per id (`ORDER BY changed_at DESC LIMIT 1 BY id`). The old rows are the history on the Brand page.

| Table | Holds |
|---|---|
| `brands` | One row per brand change (import, approval). |
| `brand_items` | Every brand item and every review action on it. |
| `requests` | Every post or template request. |
| `outputs` | Every made output (the text slots; images stay in the browser). |
| `check_runs` | Every check result per output. |
| `model_calls` | Every Gemini call: model, prompt, settings, text output, time. Never image data. |
| `compare_runs` | The Without / With test runs. |
| `gaps` | Requests for formats with no template (Gap inbox). |
| `agent_calls` | Every MCP tool call from an outside agent. |
| `cache` | Cached reads (Figma, Tavily) as a fallback. |

## Guardrails

- **Every area has an owner.** Formats → product designer (#design-requests), voice and words → brand designer (#brand), claims → marketing lead (#marketing). See `lib/config/owners.ts`. Pinging is a preview today.
- **Figma is the source of truth.** The Studio offers only pillars with a 10/10 example. Others are shown but greyed out.
- Versions come from component variants. Limits come from component descriptions.
- Every output runs the brand checks. Export works only when every check passes.
- **No AI people as real people.** Real, named people (event speakers) come from uploads only. Gemini only edits the photo. Uploaded photos stay in the browser and are never saved or committed.
- Gemini runs only on a user action, never in a loop. On a 503 it retries once with a fallback model.
- Secrets live only in environment variables, never in the repo.

More detail: [Design.md](./Design.md).

## Notes

- ClickHouse Cloud idles after 15 minutes. The first call can take 10 to 30 seconds. The app waits up to 30 seconds.

## Credits

Inspired by Paul Jun's "Brand as Software" essay (Ramp).

## License

MIT
