// The website chatbot builder's records (server.js, lib/crawl.js and demo.js). Global names for the
// JSDoc comments; only used by the type check (npm run typecheck).

/** One page read from a website (crawlSite() in lib/crawl.js, or the demo site). */
interface CrawledPage {
  url: string;
  title: string;
  description?: string;
  text: string;
}

/** A piece of a page's text, the unit the bot searches (chunkPages() in lib/search.js). */
interface PageChunk {
  /** The page it came from, counting from 1. */
  page: number;
  text: string;
}

/** The bot_profile tool's answer as Claude (or sample mode) sent it: any field may be missing. */
interface RawBotProfile {
  business_name?: unknown;
  summary?: unknown;
  greeting?: unknown;
  starter_questions?: unknown;
  contact?: unknown;
  gaps?: unknown;
  brand_color?: unknown;
}

/** What the owner can change about a bot (title, greeting, starter questions, colour). */
interface BotSettings {
  title: string;
  greeting: string;
  starters: string[];
  /** A #rrggbb colour. */
  color: string;
}

/** A chatbot built from a website. */
interface Bot {
  id: string;
  /** True for the shared demo guesthouse bot. */
  demo: boolean;
  sourceUrl: string;
  /** ISO time. */
  createdAt: string;
  profile: { name: string; summary: string; contact: string; gaps: string[] };
  settings: BotSettings;
  pages: { url: string; title: string; chars: number }[];
  skipped: number;
  chunkCount: number;
  /** The page text just built, kept for this request only (keys starting with _ are not saved). */
  _chunks?: PageChunk[];
  chats: number;
  model: string;
}

/** The chatbot builder's store (createStore('bots') in server.js). */
interface BotStoreData {
  bots: Bot[];
  seeded: boolean;
}

/** A website excerpt the bot was given for an answer, numbered as Claude cites it. */
interface BotSource {
  n: number;
  title: string;
  url: string;
}
