# AI Website Chatbot Builder

![CI](https://github.com/Taje-P-A-Thomas/site-chatbot-builder/actions/workflows/ci.yml/badge.svg)

Paste a website address and get a chat assistant for it. The server reads up to 12 pages of the site, Claude writes the bot's greeting and starter questions, and the bot answers visitors' questions from the site's own text, citing the pages it used. When the site doesn't cover something, it says so and points people to the business's contact details instead of guessing. One script tag puts the bubble on any website.

Part of Tajé Thomas's AI portfolio. Designed and Developed by Tajé Pierre André Thomas. Powered by Claude.

**Live demo:** https://taje-site-chatbot-builder.vercel.app  
**Portfolio pillar:** AI & Software Systems  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

## Screenshots

![The demo guesthouse bot: pages it learned from and a live preview](docs/screenshots/home.jpg)
_The demo guesthouse bot: pages it learned from and a live preview._

![The preview answering a visitor with sources](docs/screenshots/preview-chat.jpg)
_The preview answering a visitor with sources._

![The account panel for the shared demo account](docs/screenshots/account.jpg)
_The account panel for the shared demo account._

A fictional demo site (Mango Walk Guesthouse in Treasure Beach) is included at `/demo-site/`, already wired up with the bubble, so visitors can try it without a website of their own.

## How it works

1. **Reading the site** (`lib/crawl.js`): starts at the address given, follows links on the same site, breadth first, up to `MAX_PAGES`. It reads HTML and plain text only, respects robots.txt, skips images, PDFs and scripts, and strips menus, scripts and styles so only readable text is kept (the home page keeps its header and footer, where contact details usually are).
2. **Safety**: only http and https on normal ports; usernames and passwords in the URL are refused; every host is looked up first and private, loopback and cloud-metadata addresses are refused, again on each redirect; pages are capped at 2 MB and 10 seconds. This stops the builder from being used to reach internal services.
3. **Indexing**: text is split into overlapping pieces and searched with BM25 keyword ranking (no vector database needed, the same approach as the docs chat app).
4. **Profile**: one structured-output call writes the business name, a summary, a greeting, four starter questions, the contact details as printed, questions the site doesn't answer, and a brand colour.
5. **Answers**: each question pulls the six best pieces, Claude answers only from them with [1] style citations, and the reply lists the pages it used. Site text and visitor messages are treated as data, so instructions hidden in a page are ignored.

Sites that only show their text after JavaScript runs (some app-style sites) may come back thin; the builder reports how many pages it could read.
- Bot answers show bullet lists and bold properly, built safely (escaped first, fixed tags only).

## Put it on a website

```html
<script src="https://YOUR-APP.vercel.app/widget.js" data-bot="BOT_ID" defer></script>
```

Add `data-open="true"` to start with the chat open. Set `ALLOWED_ORIGINS` to the client's domains so only their site can use the bot.

## Demo mode and shared interface

- **Works without a key.** `GET /api/ai-status` tells the page whether `ANTHROPIC_API_KEY` is set. Without it, the header shows "Demo mode", a short note explains that the AI steps are paused, and any AI button opens a friendly explanation instead of a bare error.
- **All 11 apps menu** in the header links every live demo in the portfolio.
- **Look and feel:** a slow-moving light in the hero, cards that fade in and light up under the pointer, phone-safe layouts, and a footer linking the other apps. The shared files are `public/ui.js` and the stylesheets `public/base.css`, `controls.css`, `visuals.css`, `status.css` and `footer-and-access.css`, loaded in that order.

## Quality pass (December 22, 2026)

Every page scores 99 to 100 in Google Lighthouse for performance, accessibility, best practices and SEO on phone and desktop. The font is self-hosted, each page has a description, share preview and its own icon, the app menu works by keyboard with a "Skip to the app" link, unknown addresses get a friendly 404 page, and `vercel.json` adds security headers.

## Accounts

The **Sign in** button in the header opens a small dialog: sign in, create an account with an email and password, or **Try the demo account** in one tap.

- **Signed out** works as before: the shared demo data, cleared at midnight Jamaica time.
- **With your own account** the app saves the chatbots they build; the embed code keeps working on any website to your account, with no daily reset. Only you can see or change it. You can delete the account and everything in it from the account panel.
- **The demo account** is shared by every visitor who taps it and uses the live demo data. It can look at owner views but not change them.
- AI limits don't change when you sign in: the same per-visitor rate limits and sample mode apply to everyone.

Passwords are hashed with scrypt and a salt per user; a session is a random token sent as `Authorization: Bearer …`, of which only a SHA-256 hash is stored (30 days, 1 day for the demo). Sign-in attempts are limited per visitor and per email (10 per 10 minutes) in Postgres. Accounts live in tables `aip_users` and `aip_auth_sessions`; a member's saved work is filed under their own workspace key, so no account can read another's.

| Route | What it does |
|-------|--------------|
| `POST /api/account/signup` | `{ email, password, name? }` → `{ token, account }` |
| `POST /api/account/signin` | `{ email, password }` → `{ token, account }` |
| `POST /api/account/demo` | signs in to the shared demo account |
| `POST /api/account/signout`, `GET /api/account/me` | sign out; who is signed in |
| `DELETE /api/account` | `{ password }` → deletes the account and its saved work |
| `GET /api/account/members` | owner only: how many accounts, and the newest |

Settings: `OWNER_EMAILS` (comma-separated, also read as `ADMIN_EMAILS`) names the owner's sign-in emails; `SIGN_IN_LIMIT_MAX` changes the sign-in limit. Without a database the account routes answer 503 and the app carries on signed out.

## Run it locally

```bash
npm install
cp .env.example .env   # then add your ANTHROPIC_API_KEY
export $(grep -v '^#' .env | xargs)
npm start
```

Open http://localhost:3011 and press "Try the demo guesthouse site". To crawl a site running on your own machine, set `ALLOW_PRIVATE_URLS=1` (local testing only, never in production).

## Settings

See `.env.example`. `ANTHROPIC_API_KEY` and `DATABASE_URL` are required. `MAX_PAGES` (default 12, up to 30) and `ALLOWED_ORIGINS` are optional.

## API

- `GET /api/meta`
- `POST /api/bots` {url}, `POST /api/bots/demo`
- `GET /api/bots`, `GET /api/bots/:id`, `PUT /api/bots/:id` {settings: title, greeting, color, starters}, `DELETE /api/bots/:id`
- `GET /api/widget/:id` and `POST /api/widget/:id/chat` {messages}: public, with CORS, used by the widget
- `GET /widget.js`, `GET /demo-site/`
- `GET /health`

## Deploy

Import this repository into Vercel as a new project and leave **Root Directory** empty. Add `ANTHROPIC_API_KEY` (your Claude key) and `DATABASE_URL` (a Neon pooled connection string), then deploy. The app creates its own tables on the first visit. Optional: `CLAUDE_MODEL`, `RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_MIN`.

## Rebuild or extend it with Claude Code

`CLAUDE_CODE_PROMPT.md` has the prompt that describes this app, ready to paste into Claude Code.

## Built with

| | |
|---|---|
| **Languages** | JavaScript, HTML, CSS, SQL |
| **Tools** | Node.js 24, Express 5, Anthropic SDK (Claude API), Neon Postgres (pg), Vercel Functions, same-site crawler with SSRF protection and robots.txt, BM25 search, embeddable widget script |
| **Architecture** | Paste a URL → same-site crawler (robots.txt rules, private-address block, size and time limits) → pages split and indexed with BM25 → Claude answers with sources → Neon Postgres → one-line embed widget |

## Checks

- `npm run lint`, `npm run typecheck` and `npm run format:check`: ESLint, the JSDoc type check (TypeScript) and Prettier
- `npm test`: unit tests, plus the end-to-end smoke test when `TEST_DATABASE_URL` points at an empty Postgres database (CI runs it on Postgres 16)

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
