// Small, careful website reader for the chatbot builder.
// - Only http(s) on the default ports, no usernames or passwords in the URL.
// - Every host is resolved first and private, loopback and link-local addresses are refused, so
//   the server can't be used to reach internal services (set ALLOW_PRIVATE_URLS=1 for local tests).
// - Redirects are followed by hand (max 3) and checked again; pages are capped at 2 MB and 10 s.
// - Only HTML and plain text pages are read, same site only, and robots.txt Disallow rules for
//   all user agents are respected.
const dns = require('dns').promises;
const net = require('net');

const UA = 'TajePortfolioSiteBot/1.0 (+demo chatbot builder)';
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10000;
const SKIP_EXT =
  /\.(pdf|jpe?g|png|gif|webp|svg|ico|css|js|mjs|json|xml|zip|gz|rar|mp3|mp4|mov|avi|woff2?|ttf|eot|docx?|xlsx?|pptx?)$/i;

/** True for private, loopback, link-local and other non-public addresses. @param {string} ip @returns {boolean} */
function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return (
    v === '::' ||
    v === '::1' ||
    v.startsWith('fc') ||
    v.startsWith('fd') ||
    v.startsWith('fe8') ||
    v.startsWith('fe9') ||
    v.startsWith('fea') ||
    v.startsWith('feb') ||
    v.startsWith('ff')
  );
}

const allowPrivate = () => process.env.ALLOW_PRIVATE_URLS === '1';
/** An error whose message is shown to the visitor. @param {string} msg @param {number} [status] */
const userError = (msg, status = 400) => Object.assign(new Error(msg), { status });

/**
 * Normalise what the user typed into a URL we are willing to read.
 * @param {unknown} input
 * @returns {URL}
 */
function normalizeUrl(input) {
  let s = String(input || '').trim();
  if (!s) throw userError('Enter a website address.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try {
    u = new URL(s);
  } catch {
    throw userError("That doesn't look like a website address.");
  }
  if (!['http:', 'https:'].includes(u.protocol)) throw userError('Only http and https websites can be read.');
  if (u.username || u.password) throw userError('Remove the username and password from the address.');
  if (u.port && !allowPrivate()) throw userError("Use the website's normal address, without a port number.");
  if (!u.hostname.includes('.') && !allowPrivate()) throw userError('Enter a full website address, like example.com.');
  u.hash = '';
  return u;
}

/** Throws when the host is (or resolves to) a private address. @param {string} hostname */
async function assertPublicHost(hostname) {
  if (allowPrivate()) return;
  const host = hostname.replace(/^\[|\]$/g, '');
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host))
    throw userError('That address points to a private network.');
  let addrs;
  try {
    addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  } catch {
    throw userError(`Couldn't find ${host}. Check the address.`);
  }
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address)))
    throw userError('That address points to a private network.');
}

/**
 * A fetched page: its text and kind, or (for an error status) no text.
 * @typedef {{ url: string, html: string, type: 'text' | 'html' } | { url: string, status: number, html: null }} FetchedPage
 */

/**
 * Fetch one page safely. Returns { url, html, type } or null for pages we skip.
 * @param {string} url
 * @param {{ redirects?: number }} [options]
 * @returns {Promise<FetchedPage | null>}
 */
async function getPage(url, { redirects = 3 } = {}) {
  let current = new URL(url);
  for (let hop = 0; hop <= redirects; hop++) {
    await assertPublicHost(current.hostname);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    let res;
    try {
      res = await fetch(current, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'user-agent': UA, accept: 'text/html,text/plain;q=0.8' },
      });
    } catch (err) {
      clearTimeout(timer);
      throw userError(
        /** @type {Error} */ (err).name === 'AbortError'
          ? `${current.hostname} took too long to answer.`
          : `Couldn't reach ${current.hostname}.`,
        502,
      );
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      clearTimeout(timer);
      const loc = res.headers.get('location');
      if (!loc) return null;
      const next = new URL(loc, current);
      if (!['http:', 'https:'].includes(next.protocol)) return null;
      current = next;
      continue;
    }
    try {
      if (!res.ok) return { url: current.href, status: res.status, html: null };
      const type = (res.headers.get('content-type') || '').toLowerCase();
      if (!/text\/html|application\/xhtml|text\/plain/.test(type)) return null;
      const len = Number(res.headers.get('content-length') || 0);
      if (len > MAX_BYTES) return null;
      // A 2xx answer with an HTML or text type carries a body.
      const reader = /** @type {ReadableStream<Uint8Array>} */ (res.body).getReader();
      /** @type {Uint8Array[]} */
      const parts = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > MAX_BYTES) {
          ctrl.abort();
          break;
        }
        parts.push(value);
      }
      const html = Buffer.concat(parts.map((p) => Buffer.from(p))).toString('utf8');
      return { url: current.href, html, type: type.includes('text/plain') ? 'text' : 'html' };
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

/** @type {Record<string, string>} */
const ENT = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  hellip: '...',
  copy: '(c)',
  eacute: 'é',
  reg: '(R)',
  trade: '(TM)',
  bull: '-',
  middot: '·',
};
/** Decode HTML character references. @param {string} s */
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, /** @type {string} */ e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
    }
    return ENT[e.toLowerCase()] ?? m;
  });

/**
 * Turn HTML into readable text, plus its title, description and links.
 * @param {string} html
 * @param {URL} baseUrl
 * @param {{ keepChrome?: boolean }} [options]  keepChrome keeps the nav and the text outside <main>
 * @returns {{ title: string, description: string, text: string, links: string[] }}
 */
function htmlToText(html, baseUrl, { keepChrome = false } = {}) {
  const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim());
  const description = decode(
    html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i)?.[1] || '',
  ).trim();
  /** @type {string[]} */
  const links = [];
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"'#][^"']*)["']/gi)) {
    try {
      links.push(new URL(decode(m[1]), baseUrl).href);
    } catch {
      /* ignore bad links */
    }
  }
  let body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template|iframe|canvas|form|select)\b[\s\S]*?<\/\1>/gi, ' ');
  if (!keepChrome) body = body.replace(/<(nav)\b[\s\S]*?<\/\1>/gi, ' ');
  const main = body.match(/<main\b[\s\S]*?<\/main>/i)?.[0];
  if (main && !keepChrome) body = main;
  const text = decode(
    body
      .replace(/<(br|hr)\b[^>]*>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<\/(p|div|section|article|h[1-6]|li|ul|ol|table|tr|header|footer|main|aside|blockquote|dd|dt)>/gi, '\n')
      .replace(/<(td|th)\b[^>]*>/gi, ' | ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, description, text, links };
}

/**
 * A check for paths robots.txt lets every bot read.
 * @param {unknown} txt
 * @returns {(path: string) => boolean}
 */
function parseRobots(txt) {
  /** @type {string[]} */
  const rules = [];
  let applies = false;
  for (const raw of String(txt || '').split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    const [k, ...rest] = line.split(':');
    const v = rest.join(':').trim();
    if (/^user-agent$/i.test(k)) applies = v === '*';
    else if (applies && /^disallow$/i.test(k) && v) rules.push(v);
  }
  return (path) => !rules.some((r) => path.startsWith(r.replace(/\*.*$/, '')));
}

/**
 * Read up to maxPages pages of one site, breadth first from the start URL.
 * Returns { pages: [{ url, title, description, text }], skipped }.
 * @param {string} startInput  the address the visitor typed
 * @param {{ maxPages?: number, budgetMs?: number, onPage?: (page: { url: string, title: string }) => void }} [options]
 */
async function crawlSite(startInput, { maxPages = 12, budgetMs = 45000, onPage } = {}) {
  const start = normalizeUrl(startInput);
  const started = Date.now();
  /** @type {(path: string) => boolean} */
  let allowed = () => true;
  try {
    const robots = await getPage(new URL('/robots.txt', start).href, { redirects: 1 });
    if (robots?.html && robots.type === 'text') allowed = parseRobots(robots.html);
  } catch {
    /* no robots.txt is fine */
  }

  /** @param {URL} u */
  const sameSite = (u) => u.hostname.replace(/^www\./, '') === start.hostname.replace(/^www\./, '');
  /** @type {Set<string>} */
  const seen = new Set();
  const queue = [start.href];
  /** @type {{ key: string, url: string, title: string, description: string, text: string }[]} */
  const pages = [];
  let skipped = 0;
  /** @type {unknown} */
  let firstError = null;
  seen.add(start.origin + start.pathname.replace(/\/$/, '') + start.search);

  while (queue.length && pages.length < maxPages && Date.now() - started < budgetMs) {
    const batch = queue.splice(0, 3);
    const results = await Promise.all(
      batch.map(async (href) => {
        const u = new URL(href);
        if (!allowed(u.pathname)) {
          skipped++;
          return null;
        }
        try {
          return await getPage(href);
        } catch (err) {
          firstError = firstError || err;
          return null;
        }
      }),
    );
    for (const r of results) {
      if (!r || !r.html) {
        if (r) skipped++;
        continue;
      }
      const finalUrl = new URL(r.url);
      if (!sameSite(finalUrl)) continue;
      const key = finalUrl.origin + finalUrl.pathname.replace(/\/$/, '');
      if (pages.some((p) => p.key === key)) continue;
      const parsed =
        r.type === 'text'
          ? { title: finalUrl.pathname, description: '', text: r.html.slice(0, 200000), links: [] }
          : htmlToText(r.html, finalUrl, { keepChrome: pages.length === 0 });
      if (parsed.text.length < 40) {
        skipped++;
        continue;
      }
      pages.push({
        key,
        url: finalUrl.href,
        title: parsed.title || finalUrl.pathname,
        description: parsed.description,
        text: parsed.text.slice(0, 40000),
      });
      onPage?.(pages[pages.length - 1]);
      for (const link of parsed.links) {
        let lu;
        try {
          lu = new URL(link);
        } catch {
          continue;
        }
        lu.hash = '';
        if (!['http:', 'https:'].includes(lu.protocol) || !sameSite(lu) || SKIP_EXT.test(lu.pathname)) continue;
        if (lu.search.length > 60) continue;
        const k = lu.origin + lu.pathname.replace(/\/$/, '') + lu.search;
        if (seen.has(k)) continue;
        seen.add(k);
        queue.push(lu.href);
      }
    }
  }
  if (!pages.length)
    throw (
      firstError ||
      userError("Couldn't read any pages from that site. It may block bots or need JavaScript to show its text.", 422)
    );
  return { pages: pages.map(({ key: _key, ...p }) => p), skipped, start: start.href };
}

module.exports = { crawlSite, htmlToText, normalizeUrl, isPrivateIp, parseRobots };
