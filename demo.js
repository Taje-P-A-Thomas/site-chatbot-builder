// Sample mode for the website chatbot builder: answers in place of the Claude API when no API key
// is set. respond(body) gets the exact request the app would send and returns:
//   - { json } bot_profile when a bot is built (hand-written for the demo guesthouse, built from the
//     pages' own text for any other site),
//   - { text } when a visitor chats: the demo guesthouse answers from its pages with citations; any
//     other bot answers with the closest sentences from the website excerpts it was given.
// See lib/claude.js (useDemo).

// ---------- The demo guesthouse (Mango Walk, Treasure Beach) ----------
const DEMO_PROFILE = {
  business_name: 'Mango Walk Guesthouse',
  summary:
    "A family-run guesthouse with eight rooms, two minutes' walk from Frenchman's Bay in Treasure Beach on Jamaica's south coast, with home-cooked Jamaican breakfast included in every stay.",
  greeting:
    "Hi! I'm the Mango Walk assistant. Ask me about rooms and rates, check-in, airport transfers or things to do around Treasure Beach.",
  starter_questions: [
    'How much is the Sea View Room?',
    'What time is check-in?',
    'Do you arrange airport transfers?',
    'What is your cancellation policy?',
  ],
  contact: 'Phone / WhatsApp: (876) 555-0198 · Email: stay@mangowalk.example',
  gaps: [
    'Is the guesthouse wheelchair accessible?',
    'Do you offer discounts for long or weekly stays?',
    'Can I check room availability for my dates online?',
  ],
  brand_color: '#e8891c',
};

// Each answer cites pages by tag; tags become [n] using the sources the server found.
/** @type {Record<string, RegExp>} */
const PAGES = {
  home: /treasure beach|^mango walk guesthouse/i,
  rooms: /rooms/i,
  policies: /polic/i,
  things: /things to do/i,
  faq: /faq|questions/i,
};
/** @type {Record<string, string>} */
const ROOMS = {
  garden:
    'The Garden Room has a queen bed, opens onto the garden and sleeps 2: US$95 per night from May to mid-December, and US$115 from mid-December to April {rooms}.',
  sea: 'The Sea View Room has a king bed, a balcony facing the sea and air conditioning, and sleeps 2: US$135 per night in low season and US$160 in high season {rooms}.',
  family:
    'The Family Cottage is a separate cottage with a queen bed, two single beds, a kitchenette and air conditioning, and sleeps 4: US$190 per night in low season and US$225 in high season, and children under 5 stay free {rooms}.',
};
const INTENTS = [
  {
    id: 'greet',
    re: /^(hi|hello|hey|good (morning|afternoon|evening)|yo)\b[!. ]*$/i,
    a: 'Hi! I can help with rooms and rates, check-in times, deposits and cancellations, airport transfers and things to do around Treasure Beach. What would you like to know?',
  },
  {
    id: 'thanks',
    re: /^(thanks|thank you|thx|cheers|great,? thanks|perfect|ok(ay)? thanks?)\b[!. ]*$/i,
    a: "You're welcome! Enjoy planning your stay in Treasure Beach.",
  },
  {
    id: 'book',
    re: /\b(book|booking|reserve|reservation|availab|free on|vacan|contact|phone|call|whatsapp|email|front desk)\b/i,
    a: "I can't check availability or take bookings here, but the team can: call or WhatsApp (876) 555-0198, or email stay@mangowalk.example. The front desk is open 8 AM to 9 PM daily {home}.",
  },
  {
    id: 'rooms',
    re: /\b(price|prices|rate|rates|cost|costs|how much|per night|room|rooms|cottage|sleeps?|bed|accommodat|stay cost|high season|low season)\b/i,
    a: 'Rates are per room per night in US dollars and include breakfast for two {rooms}:\n- Garden Room (sleeps 2): US$95 low season, US$115 from mid-December to April\n- Sea View Room (sleeps 2, sea-view balcony, air conditioning): US$135 low, US$160 high\n- Family Cottage (sleeps 4, kitchenette, air conditioning): US$190 low, US$225 high\nGCT of 10% is added at checkout {rooms}.',
  },
  {
    id: 'checkin',
    re: /\b(check.?in|check.?out|arriv\w*|late|early|lockbox|key)\b/i,
    a: "Check-in is from 2 PM to 9 PM and check-out is by 11 AM {policies}. Late check-out until 3 PM costs US$30 if the room is free, and if you arrive after 9 PM, message them on WhatsApp and they'll leave your key in a lockbox {policies}.",
  },
  {
    id: 'cancel',
    re: /\b(cancel|cancellation|refund|hurricane|change (my )?dates|move (my )?dates)\b/i,
    a: 'Cancel 14 days or more before arrival for a full refund of your deposit; cancellations within 14 days keep the deposit {policies}. If a hurricane warning is issued for Jamaica, you can move your dates at no charge {policies}.',
  },
  {
    id: 'deposit',
    re: /\b(deposit|pay|payment|card|visa|mastercard|cash|bank transfer|balance)\b/i,
    a: 'A 30% deposit secures your booking. The balance is paid on arrival by card (Visa, Mastercard), cash in US or Jamaican dollars, or bank transfer {policies}.',
  },
  {
    id: 'transfer',
    re: /\b(airport|(?<!bank )transfers?|pick ?up|shuttle|montego|sangster|kingston|norman manley|get there|getting there|how far|drive from|taxi)\b/i,
    a: 'Treasure Beach is about 2.5 hours by road from Sangster International Airport in Montego Bay and about 3 hours from Norman Manley International in Kingston {home}. Private transfers for up to four people cost US$130 each way from Montego Bay or US$160 each way from Kingston; book at least 48 hours before you arrive {home}.',
  },
  {
    id: 'food',
    re: /\b(breakfast|dinner|lunch|food|meal|meals|eat|coffee|vegan|vegetarian|gluten|diet|dietary|allerg)\b/i,
    a: 'Breakfast for two is included with every stay, starting with Blue Mountain coffee and fresh fruit from the garden {home}. Dinner is available Tuesday to Saturday for US$22 per person {rooms}, and they regularly cook vegetarian, vegan and gluten-free breakfasts: just say so when you book {faq}.',
  },
  {
    id: 'kids',
    re: /\b(kid|kids|child|children|family|baby|babies|toddler|cot|crib|high chair|infant)\b/i,
    a: "Yes, families are welcome. The Family Cottage sleeps four, children under 5 stay free, and there's a cot and a high chair you can borrow {faq}.",
  },
  {
    id: 'ac',
    re: /\b(air.?con\w*|a\/c|ac|aircon|fans?|hot at night)\b/i,
    a: 'The Sea View Room and the Family Cottage have air conditioning. The Garden Room has a ceiling fan and the sea breeze {faq}.',
  },
  {
    id: 'wifi',
    re: /\b(wi-?fi|internet|wireless|video call|work remotely|signal)\b/i,
    a: "Yes, free Wi-Fi reaches every room, and it's good enough for video calls most of the time {faq}.",
  },
  {
    id: 'beach',
    re: /\b(beach|swim|swimming|sea(?![ -]?view)|ocean|bay|snorkel)\b/i,
    a: "Frenchman's Bay is a two-minute walk from the guesthouse {home}. It's calm most mornings, but the sea can be rough in the afternoon, so swim where the locals swim and ask the hosts about conditions {faq}.",
  },
  {
    id: 'pets',
    re: /\b(pet|pets|dog|dogs|cat|cats|animal)\b/i,
    a: 'Sorry, no pets, except service animals {policies}.',
  },
  {
    id: 'smoke',
    re: /\b(smok|cigar|vape)\b/i,
    a: "There's no smoking inside the rooms, but smoking is fine in the garden {policies}.",
  },
  {
    id: 'rules',
    re: /\b(rules|quiet|noise|visitor|guests? over|party)\b/i,
    a: 'House rules {policies}: no smoking inside the rooms (the garden is fine), quiet hours from 10 PM to 7 AM, no pets except service animals, and visitors are welcome in the garden until 9 PM.',
  },
  {
    id: 'things',
    re: /\b(things to do|do around|nearby|near by|around here|what (can|to|should) (we|i|you) do|explore|places to (go|visit|see)|activit|tour|tours|excursion|pelican|ys falls|waterfall|lovers|black river|crocodile|safari|fishing|yoga|day trip|driver|sightsee|attraction)\b/i,
    a: "Some favourites near Treasure Beach {things}:\n- Pelican Bar, a bar on stilts in the sea: boat trips US$35 per person return\n- YS Falls (about 45 minutes) and Lovers' Leap (30 minutes)\n- Black River safari to see crocodiles and mangroves (about 40 minutes)\n- Early-morning fishing with local fishermen, US$60 per person (ask Lorna to book)\n- Free yoga on the lawn for guests, Sundays at 7 AM\nA full-day driver for day trips costs about US$120 {things}.",
  },
  { id: 'parking', re: /\b(park|parking)\b/i, a: "Yes, there's free parking for guests on the property {home}." },
  {
    id: 'minstay',
    re: /\b(minimum|min stay|how many nights|christmas|new year|one night|1 night)\b/i,
    a: 'The minimum stay is 2 nights, or 4 nights over Christmas and New Year (December 20 to January 3) {rooms}.',
  },
  {
    id: 'atm',
    re: /\b(atm|cash machine|withdraw|need cash)\b/i,
    a: 'The nearest ATM is in Southfield, about 15 minutes by car, and many places in Treasure Beach prefer cash {faq}.',
  },
  {
    id: 'extras',
    re: /\b(extra|extras|laundry|bike|bicycle|cycle|extra adult|extra person|fourth person)\b/i,
    a: 'Extras {rooms}: an extra adult in the Family Cottage is US$25 per night, dinner is US$22 per person (Tuesday to Saturday), laundry is US$10 per load and bicycle hire is US$12 per day.',
  },
  {
    id: 'tax',
    re: /\b(tax|gct|fees?|service charge)\b/i,
    a: 'Government tax (GCT) of 10% is added to the room rate at checkout {rooms}.',
  },
  {
    id: 'about',
    re: /\b(who runs|owner|hosts?|about you|how many rooms|family.?run|since when|history)\b/i,
    a: 'Mango Walk is a family-run guesthouse with eight rooms, welcoming guests since 2011 {home}. Hosts Lorna and Patrick know everyone in town and can book fishing trips and tours {home}.',
  },
  {
    id: 'water',
    re: /\b(water|drinking water|hammocks?|honesty bar)\b/i,
    a: 'Guests get free Wi-Fi and filtered drinking water, and there are garden hammocks and an honesty bar {home}.',
  },
];
const DEMO_FALLBACK =
  "I don't have that information on the Mango Walk website. For that, it's best to contact the guesthouse directly: Phone / WhatsApp (876) 555-0198 or stay@mangowalk.example.";

/**
 * A website excerpt from the server's prompt, numbered as the answer cites it.
 * @typedef {{ n: number, page: string, text: string }} DemoSource
 */

/** @param {unknown} system @returns {DemoSource[]} */
function parseSources(system) {
  return [...String(system || '').matchAll(/<source n="(\d+)" page="([^"]*)">\n?([\s\S]*?)\n?<\/source>/g)].map(
    (m) => ({ n: Number(m[1]), page: m[2], text: m[3] }),
  );
}
/**
 * Turns the {page} tags in an answer into [n] citations of the sources the server found.
 * @param {string} text
 * @param {DemoSource[]} sources
 */
function cite(text, sources) {
  return text
    .replace(/\s?\{(\w+)\}/g, (all, /** @type {string} */ tag) => {
      const re = PAGES[tag];
      const s = re && sources.find((x) => re.test(x.page));
      return s ? ` [${s.n}]` : '';
    })
    .replace(/(\[\d+\])(\s*\1)+/g, '$1');
}

/**
 * @param {ClaudeMessageParam[]} messages
 * @param {DemoSource[]} sources
 */
function demoAnswer(messages, sources) {
  const users = messages.filter((m) => m.role === 'user').map((m) => String(m.content || ''));
  const q = users[users.length - 1] || '';
  /** @param {string} text */
  const match = (text) => INTENTS.filter((it) => it.re.test(text));
  let hits = match(q);
  // Greetings and thanks only count when that's all the message says.
  if (hits.length > 1) hits = hits.filter((h) => h.id !== 'greet' && h.id !== 'thanks');
  // A short follow-up ("and in high season?") carries on the previous topic.
  if (!hits.length && users.length > 1 && q.split(/\s+/).length <= 7)
    hits = match(users[users.length - 2]).filter((h) => h.id !== 'greet' && h.id !== 'thanks');
  if (!hits.length) return DEMO_FALLBACK;
  // Prefer specific topics over the broad "rooms" one, and answer at most two topics.
  const specific = hits.filter((h) => h.id !== 'rooms' && h.id !== 'book');
  let chosen = (specific.length ? specific : hits).slice(0, 2);
  if (/\b(book|reserve|availab)/i.test(q) && !chosen.some((h) => h.id === 'book'))
    chosen = [/** @type {(typeof INTENTS)[number]} */ (INTENTS.find((h) => h.id === 'book')), ...chosen].slice(0, 2);
  const parts = chosen.map((h) => {
    if (h.id === 'rooms' || (h.id === 'kids' && /\b(price|cost|how much)\b/i.test(q))) {
      const ctx = q.split(/\s+/).length <= 7 && users.length > 1 ? `${q} ${users[users.length - 2]}` : q;
      const which = /** @type {string[]} */ (
        [
          /garden/i.test(ctx) && 'garden',
          /sea.?view|balcony|king/i.test(ctx) && 'sea',
          /family|cottage|four|4 people/i.test(ctx) && 'family',
        ].filter(Boolean)
      );
      if (which.length) return which.map((w) => ROOMS[w]).join(' ');
    }
    return h.a;
  });
  return cite(parts.join('\n\n'), sources);
}

// ---------- Any other website ----------
const STOP = new Set(
  'a an and are as at be but by can do does for from has have how i if in is it its me my no not of on or our so that the their them then there these they this to was we were what when where which who why will with you your do does please tell about'.split(
    ' ',
  ),
);
/** @param {unknown} s */
const tok = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(ing|ed)$/, '').replace(/(?<!s)s$/, ''));

const INTENT_WORDS = new Set(['much', 'cost', 'price', 'pric', 'charge', 'fee', 'rate', 'expensive', 'cheap']);
/** @type {Array<[RegExp, string[]]>} */
const EXPAND = [
  [
    /\b(where|located|location|address|find you|directions|get there)\b/i,
    ['address', 'find', 'road', 'street', 'avenue', 'locat', 'direction', 'visit'],
  ],
  [
    /\b(hours|open|opening|close|closing|when)\b/i,
    ['open', 'hour', 'closed', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'daily'],
  ],
  [/\b(book|appointment|reserve|reservation|schedule)\b/i, ['book', 'appointment', 'reserv', 'schedule']],
  [/\b(contact|phone|call|email|reach)\b/i, ['phone', 'call', 'email', 'contact']],
  [/\b(deliver|shipping|ship)\b/i, ['deliver', 'delivery', 'shipping', 'ship']],
  [/\b(refund|return|cancel)\b/i, ['refund', 'return', 'cancel', 'cancellation']],
];

// Remove the page title and menu words that run into the first sentence of an excerpt.
/** @param {string} text @param {string} page */
function cleanExcerpt(text, page) {
  let t = String(text).replace(/\s+/g, ' ').trim();
  const parts = String(page || '')
    .split(/\s+[|·–—-]\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 2);
  if (page) t = t.split(page).join(' ').replace(/\s+/g, ' ').trim();
  const firstEnd = t.search(/[.!?](\s|$)/);
  const head = firstEnd === -1 ? t : t.slice(0, firstEnd);
  let cut = -1;
  for (const p of parts) {
    const i = head.lastIndexOf(p);
    if (i !== -1 && i + p.length < head.length - 3) cut = Math.max(cut, i + p.length);
  }
  if (cut > 0) t = t.slice(cut).trim();
  return t;
}

/**
 * @param {string} system
 * @param {ClaudeMessageParam[]} messages
 * @param {DemoSource[]} sources
 */
function genericAnswer(system, messages, sources) {
  const name = (String(system).match(/^You are the website chat assistant for (.+?)\. /m) || [])[1] || 'this business';
  const contact = (String(system).match(/suggest contacting them: (.+?)\. Never guess\./) || [])[1] || '';
  const users = messages.filter((m) => m.role === 'user').map((m) => String(m.content || ''));
  const q = users[users.length - 1] || '';
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b[!. ]*$/i.test(q))
    return `Hi! Ask me anything about ${name} and I'll answer from their website.`;
  if (/^(thanks|thank you|thx|cheers|perfect)\b[!. ]*$/i.test(q))
    return "You're welcome! Anything else I can help with?";
  const noInfo = `I don't have that information on the ${name} website.${contact ? ` It's best to contact them directly: ${contact}.` : " It's best to contact them directly."}`;
  const priceQ = /\b(how much|cost|price|fee|charge|rate|expensive|cheap)\b/i.test(q);
  let core = tok(q).filter((w) => !INTENT_WORDS.has(w));
  if (!core.length && !priceQ && users.length > 1)
    core = tok(users[users.length - 2]).filter((w) => !INTENT_WORDS.has(w));
  const extra = EXPAND.filter(([re]) => re.test(q)).flatMap(([, w]) => w);
  if ((!core.length && !extra.length && !priceQ) || !sources.length) return noInfo;

  /** @type {{ n: number, text: string, i: number, words: Set<string> }[]} */
  const sentences = [];
  for (const s of sources) {
    const text = cleanExcerpt(s.text.replace(/\s*\n\s*-\s*/g, '. '), s.page);
    text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((x) => x.trim())
      .filter((x) => x.split(' ').length >= 4 && x.length <= 400)
      .forEach((t, i) => sentences.push({ n: s.n, text: t, i, words: new Set(tok(t)) }));
  }
  if (!sentences.length) return noInfo;
  const N = sentences.length;
  /** @param {string} w */
  const df = (w) => sentences.filter((x) => x.words.has(w)).length;
  /** @param {string} w */
  const idf = (w) => Math.log(1 + N / (df(w) || N));
  const scored = sentences
    .map((x) => {
      const hits = core.filter((w) => x.words.has(w));
      const extraHits = extra.filter((w) => x.words.has(w) || x.text.toLowerCase().includes(w));
      const money = /\d/.test(x.text) && /(\$|jmd|usd|ttd|£|€|\d,\d{3}|\d+\.\d{2})/i.test(x.text);
      const time = /\b\d{1,2}(:\d{2})?\s?(am|pm)\b/i.test(x.text);
      let score = hits.reduce((sum, w) => sum + idf(w), 0) + Math.min(extraHits.length, 2) * 0.8;
      if (priceQ && money) score += 1.5;
      if (/\b(hours|open|when)\b/i.test(q) && time) score += 1;
      return {
        ...x,
        score,
        coverage: core.length ? hits.length / core.length : extraHits.length ? 1 : 0,
        any: hits.length + extraHits.length + (priceQ && money ? 1 : 0),
      };
    })
    .filter((x) => x.any > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i);
  const best = scored[0];
  if (!best || (core.length >= 2 && best.coverage < 0.5) || (core.length === 1 && best.coverage === 0 && !extra.length))
    return noInfo;
  const picked = [best];
  const second = scored.find((x) => x !== best && x.text !== best.text && x.score >= best.score * 0.7);
  if (second) picked.push(second);
  /** @param {string} t */
  const end = (t) => (/[.!?]$/.test(t) ? t.slice(0, -1) : t);
  return `${picked.map((p) => `${end(p.text)} [${p.n}].`).join(' ')}\n\n(Sample mode: this demo has no Claude API key, so it quotes the closest lines from the website.)`;
}

// ---------- Profile for any other website ----------
/** @param {string} content */
function pagesOf(content) {
  return [...String(content).matchAll(/<page n="(\d+)" title="([^"]*)">\n([\s\S]*?)\n<\/page>/g)].map((m) => ({
    n: Number(m[1]),
    title: m[2],
    text: m[3],
  }));
}
/** @param {string} title @param {string} url */
function siteName(title, url) {
  const parts = String(title || '')
    .split(/\s+[|·–—-]\s+|\s+:\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const generic = /^(home|homepage|welcome|index|main|official site|official website)$/i;
  const cands = parts.filter((p) => !generic.test(p));
  if (cands.length) {
    const first = cands[0];
    const last = cands[cands.length - 1];
    return (last.split(' ').length < first.split(' ').length ? last : first).slice(0, 80);
  }
  try {
    const host = new URL(url, 'http://x').hostname.replace(/^www\./, '').split('.')[0];
    return host.charAt(0).toUpperCase() + host.slice(1);
  } catch {
    return 'This website';
  }
}
const PALETTE = ['#2563eb', '#0d9488', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#0891b2', '#c2410c'];

/** A bot_profile answer built with simple text rules. @param {string} content */
function genericProfile(content) {
  const url = (String(content).match(/^Website: (.*)$/m) || [])[1] || '';
  const pages = pagesOf(content);
  const home = pages[0] || { title: '', text: '' };
  const name = siteName(home.title, url);
  const all = pages.map((p) => p.text).join('\n');
  const lower = all.toLowerCase();
  const sentences = home.text
    .split(/\n+/)
    .map((line) => cleanExcerpt(line, home.title))
    .join('\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        /[.!]$/.test(s) &&
        !/[|]/.test(s) &&
        s.split(/\s+/).length >= 8 &&
        s.split(/\s+/).length <= 45 &&
        !/cookie|javascript|©|copyright|subscribe/i.test(s),
    );
  let summary = sentences.slice(0, 2).join(' ');
  if (!summary)
    summary = `${name}'s website${
      pages.length > 1
        ? `, covering ${pages
            .slice(1, 4)
            .map((p) => p.title.split(/\s+[|·–—-]\s+/)[0])
            .join(', ')}`
        : ''
    }.`;
  /** @param {RegExp} re */
  const has = (re) => re.test(lower);
  const topics = [];
  if (has(/\b(price|pricing|rates?|cost|\$|us\$|£|€|fee)\b/)) topics.push(['prices', 'How much does it cost?']);
  const HOURS =
    /\b(hours|opening|open (daily|every|from)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon-fri|daily from|closed on)\b/;
  if (has(HOURS)) topics.push(['opening hours', 'What are your opening hours?']);
  if (has(/\b(book|booking|appointment|reserve|reservation|schedule a)\b/)) topics.push(['booking', 'How do I book?']);
  if (has(/\b(deliver|delivery|shipping|ship to)\b/)) topics.push(['delivery', 'Do you deliver?']);
  if (has(/\b(service|services|we offer|our work)\b/)) topics.push(['services', 'What services do you offer?']);
  if (has(/\b(menu|dishes|food)\b/)) topics.push(['the menu', "What's on the menu?"]);
  if (has(/\b(located|address|find us|directions|street|road|avenue)\b/))
    topics.push(['location', 'Where are you located?']);
  if (has(/\b(refund|return|cancel)/)) topics.push(['refunds', 'What is your refund policy?']);
  topics.push(['contact', 'How can I contact you?']);
  const starters = topics.map((t) => t[1]).slice(0, 4);
  while (starters.length < 4)
    starters.push(
      ['What do you do?', 'Who is behind the business?', 'Where can I learn more?'][starters.length - 1] ||
        'What do you do?',
    );
  const phone = (all.match(/(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/) || [])[0] || '';
  const email = (all.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/) || [])[0] || '';
  const contact = [phone && `Phone: ${phone.trim()}`, email && `Email: ${email}`].filter(Boolean).join(' · ');
  const gaps = [];
  if (!has(/\b(price|pricing|rates?|cost|\$|£|€)\b/)) gaps.push('How much do your products or services cost?');
  if (!has(HOURS)) gaps.push('What are your opening hours?');
  if (!has(/\b(refund|return|cancel)/)) gaps.push('What is your refund or cancellation policy?');
  if (!has(/\b(wheelchair|accessib)/)) gaps.push('Is the location wheelchair accessible?');
  const what = topics
    .filter((t) => t[0] !== 'contact')
    .slice(0, 3)
    .map((t) => t[0]);
  const greeting = `Hi! I'm the ${name} assistant. Ask me about ${what.length ? `${what.join(', ')} or anything else on the website` : 'anything on the website'}.`;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return {
    business_name: name,
    summary: summary.slice(0, 380),
    greeting: greeting.split(/\s+/).length > 30 ? `Hi! Ask me anything about ${name}.` : greeting,
    starter_questions: starters.slice(0, 4),
    contact,
    gaps: gaps.slice(0, 3),
    brand_color: PALETTE[h % PALETTE.length],
  };
}

/** @template T @param {T} o @returns {T} */
const clone = (o) => JSON.parse(JSON.stringify(o));
/** @param {string} content */
function isDemoSite(content) {
  return (
    /^Website: \/demo-site\//m.test(content) ||
    (/Mango Walk Guesthouse/.test(content) && /Treasure Beach/.test(content))
  );
}

/**
 * @param {ClaudeRequest} body
 * @returns {SampleOutput}
 */
function respond(body) {
  const schema = /** @type {{ properties?: { business_name?: unknown } } | undefined} */ (
    body.output_config?.format?.schema
  );
  if (schema?.properties?.business_name) {
    const content = String(body.messages?.[0]?.content || '');
    return { json: isDemoSite(content) ? clone(DEMO_PROFILE) : genericProfile(content) };
  }
  const system = String(body.system || '');
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const sources = parseSources(system);
  if (/^You are the website chat assistant for Mango Walk Guesthouse\./m.test(system))
    return { text: demoAnswer(messages, sources) };
  return { text: genericAnswer(system, messages, sources) };
}

module.exports = { respond, DEMO_PROFILE };
