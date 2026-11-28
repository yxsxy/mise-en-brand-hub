# Mise en Brand Hub

Brand as Software hub. Hackathon project by Mise en Brand (Big Berlin Hack, "Brand as Software" track by Qontext).

The Hub turns a brand into a living system that people shape and agents use.
Give it a Figma file or a website. It finds the brand, you decide what is right, and then agents make on-brand posts that are checked before export.

## Stack

| Part | Tool | Why |
|---|---|---|
| App | Next.js (App Router), TypeScript, Tailwind CSS v4 | Web app and API routes in one repo |
| Hosting | Vercel (region `fra1`) | Preview link for every push |
| AI model | Google Gemini (REST, plain `fetch`) | Extraction, copy, image review, image generation |
| Website crawl | Tavily (REST) | Reads a website when a brand has no system yet |
| Data | ClickHouse Cloud (HTTPS interface) | Brands, items, review history, posts, check results |
| Brand source | Figma REST API | Reads the brand file by component and frame names |
| Security | Aikido | Scans the public repo |

No SDKs: every API is called with `fetch`. This keeps the number of packages small.

## Setup

1. Clone the repo and install:
   ```bash
   git clone https://github.com/yxsxy/mise-en-brand-hub
   cd mise-en-brand-hub
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your own values. Never commit `.env.local`.
3. Run `npm run dev`, then open `http://localhost:3000`.
4. Open `/api/setup` once. It creates the ClickHouse tables.
5. Open `/api/health`. Every check must say `"ok": true`.

### Use your own Gemini key

The hackathon Google project is deleted after the event. To use your own key:

1. Create a key at https://aistudio.google.com/apikey.
2. Set `GEMINI_API_KEY` in `.env.local` (local) or in Vercel under Project > Settings > Environment Variables.
3. Open `/api/health`. It lists the models your key can use. If a model in `lib/config/models.ts` is not available, change the name there.

## Endpoints

| Path | What it does |
|---|---|
| `/api/health` | Checks Gemini, Tavily, ClickHouse (`SELECT 1`) and the Figma file. Shows OK or the error for each. |
| `/api/setup` | Creates the ClickHouse database and tables. Safe to run again. |

## Notes

- ClickHouse Cloud idles after 15 minutes. The first call can take 10 to 30 seconds. The app waits up to 30 seconds.
- Feature documentation: see [Design.md](./Design.md).

## License

MIT
