/**
 * Looks up an element of this page by id (every id used here is in the page).
 * @param {string} id
 * @returns {HTMLElement}
 */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));
/** The same for an <input>. @param {string} id */
const $input = (id) => /** @type {HTMLInputElement} */ ($(id));
/** The same for a <button>. @param {string} id */
const $button = (id) => /** @type {HTMLButtonElement} */ ($(id));
/** The same for a <form>. @param {string} id */
const $form = (id) => /** @type {HTMLFormElement} */ ($(id));
/** The same for a <textarea>. @param {string} id */
const $area = (id) => /** @type {HTMLTextAreaElement} */ ($(id));
/** @param {number} n @param {string} word */
const plural = (n, word) => `${n} ${word}${Number(n) === 1 ? '' : 's'}`;
/** @param {unknown} s */
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) =>
      /** @type {Record<string, string>} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
// Answers can use simple markdown: **bold**, "- " or "1. " lists, blank lines between paragraphs.
// Everything is escaped first and only fixed tags are added, so no HTML from an answer ever runs.
/** @param {string} s */
const mdInline = (s) =>
  s
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
/** @param {unknown} src */
const md = (src) => {
  let out = '';
  /** @type {'ul' | 'ol' | null} */
  let list = null;
  /** @type {string[]} */
  let para = [];
  const flush = () => {
    if (para.length) {
      out += `<p>${para.map(mdInline).join('<br>')}</p>`;
      para = [];
    }
  };
  const close = () => {
    if (list) {
      out += `</${list}>`;
      list = null;
    }
  };
  for (const raw of esc(src ?? '')
    .replace(/\r/g, '')
    .split('\n')) {
    const line = raw.trim();
    const m = line.match(/^(?:([-*•])|(\d{1,2})[.)])\s+(.+)$/);
    if (m) {
      flush();
      const tag = m[1] ? 'ul' : 'ol';
      if (list !== tag) {
        close();
        out += `<${tag}>`;
        list = tag;
      }
      out += `<li>${mdInline(m[3])}</li>`;
      continue;
    }
    close();
    if (!line) {
      flush();
      continue;
    }
    const h = line.match(/^#{1,6}\s+(.+)$/);
    para.push(h ? `**${h[1].replace(/\*\*/g, '')}**` : line);
  }
  flush();
  close();
  return out;
};
const fmt = md;
/** @param {string} iso */
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1
    ? 'just now'
    : m < 60
      ? `${m}m ago`
      : m < 1440
        ? `${Math.round(m / 60)}h ago`
        : `${Math.round(m / 1440)}d ago`;
};
/** A link that is safe to put in an href (http or https only). @param {string} u */
const safeHref = (u) => {
  try {
    const h = new URL(u, location.origin).href;
    return /^https?:/.test(h) ? h : '#';
  } catch {
    return '#';
  }
};

/**
 * A bot as /api/bots sends it.
 * @typedef {Omit<Bot, '_chunks' | 'model'>} BotView
 * One message in the live preview. Failed turns stay on screen but are not sent back.
 * @typedef {{ role: 'user' | 'assistant', content: string, sources?: BotSource[], failed?: boolean }} ChatTurn
 */

/** @type {BotView | null} */
let bot = null;
/** @type {ChatTurn[]} */
let chat = [];
let busy = false;

/**
 * @template T  the answer's shape (from the type on the variable it is saved in)
 * @param {string} url
 * @param {RequestInit} [o]
 * @returns {Promise<T>}
 */
async function api(url, o = {}) {
  const res = await fetch(url, { ...o, headers: { 'Content-Type': 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---------- Build ----------
const STEPS = [
  'Checking the address',
  'Reading pages on the site',
  'Splitting the text into searchable pieces',
  "Writing the bot's greeting and starter questions",
];
/** @param {string} label */
function showBuilding(label) {
  $('work').innerHTML =
    `<section class="card building"><div class="msg"><span class="spinner dark"></span> <b>Building a chatbot for ${esc(label)}</b></div>
    <ul class="steps" id="steps">${STEPS.map((s, i) => `<li data-i="${i}">○ ${esc(s)}</li>`).join('')}</ul>
    <p class="muted small">Reading a site takes 20 to 40 seconds.</p></section>`;
  let i = 0;
  const tick = () => {
    document.querySelectorAll('#steps li').forEach((node) => {
      const li = /** @type {HTMLElement} */ (node);
      const n = Number(li.dataset.i);
      li.className = n < i ? 'done' : n === i ? 'on' : '';
      li.textContent = `${n < i ? '✓' : n === i ? '◌' : '○'} ${STEPS[n]}`;
    });
    if (i < STEPS.length - 1) i++;
  };
  tick();
  return setInterval(tick, 6000);
}

/**
 * @param {string | null} url  the site to read, or null for the demo site
 * @param {string} label
 */
async function build(url, label) {
  if (busy) return;
  busy = true;
  $button('build').disabled = true;
  const timer = showBuilding(label);
  try {
    /** @type {{ bot: BotView }} */
    const data = await api(url ? '/api/bots' : '/api/bots/demo', {
      method: 'POST',
      body: JSON.stringify(url ? { url } : {}),
    });
    open(data.bot);
    loadBots();
  } catch (e) {
    $('work').innerHTML =
      `<section class="card building"><div class="error-banner">⚠️ ${esc(/** @type {Error} */ (e).message)}</div></section>`;
  } finally {
    clearInterval(timer);
    busy = false;
    $button('build').disabled = false;
  }
}
$form('buildForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const u = $input('url').value.trim();
  if (u) build(u, u);
});
$button('demo').addEventListener('click', () => build(null, 'the demo guesthouse site'));

// ---------- Bot view ----------
/** @param {BotView} b */
function open(b) {
  bot = b;
  chat = [];
  const s = b.settings;
  const snippet = `<script src="${location.origin}/widget.js" data-bot="${b.id}" defer></script>`;
  $('work').innerHTML = `
    <section class="card info">
      <div>
        <h2>${esc(b.profile.name)}</h2>
        <div class="src">${b.demo ? 'Demo site: <a href="/demo-site/index.html" target="_blank">open it with the chat bubble ↗</a>' : `Built from <a href="${esc(safeHref(b.sourceUrl))}" target="_blank" rel="noopener">${esc(b.sourceUrl)}</a>`} · ${ago(b.createdAt)}</div>
        <p style="margin:10px 0 0">${esc(b.profile.summary)}</p>
      </div>
      <div class="facts">
        <div class="fact"><b>${b.pages.length}</b><span>Pages read</span></div>
        <div class="fact"><b>${b.chunkCount}</b><span>Searchable pieces</span></div>
        <div class="fact"><b>${b.chats}</b><span>Questions answered</span></div>
      </div>
      <div>
        <h3 class="section-title">Pages it learned from</h3>
        <ul class="pages">${b.pages.map((p) => `<li><a href="${esc(safeHref(p.url))}" target="_blank" rel="noopener">${esc(p.title)}</a><span class="muted small">${Math.round(p.chars / 100) / 10}k chars</span></li>`).join('')}</ul>
        ${b.skipped ? `<p class="muted small">${b.skipped} page(s) skipped (not HTML, blocked by robots.txt, or empty).</p>` : ''}
      </div>
      ${b.profile.gaps.length ? `<div class="gaps"><b>Questions the site doesn't answer yet</b> (the bot will send people to you for these):<ul>${b.profile.gaps.map((g) => `<li>${esc(g)}</li>`).join('')}</ul></div>` : ''}
      <form class="settings" id="settings">
        <div class="field"><label for="sTitle">Chat title</label><input id="sTitle" maxlength="80" value="${esc(s.title)}" /></div>
        <div class="field"><label for="sColor">Colour</label><input type="color" id="sColor" value="${esc(s.color)}" /></div>
        <div class="field span2"><label for="sGreet">Greeting</label><textarea id="sGreet" rows="2" maxlength="300">${esc(s.greeting)}</textarea></div>
        <div class="field span2"><label for="sStart">Starter questions (one per line)</label><textarea id="sStart" rows="4">${esc(s.starters.join('\n'))}</textarea></div>
        ${
          b.demo
            ? '<div class="span2 row"><button class="btn small" type="submit">Preview changes</button></div><p class="span2 muted small" style="margin:0">This demo bot is shared with every visitor, so changes show in the preview only and aren\'t saved. Build a bot from your own website to save settings or delete it.</p>'
            : '<div class="span2 row"><button class="btn small" type="submit">Save changes</button><button class="btn small ghost" type="button" id="delBot">Delete bot</button></div>'
        }
      </form>
      <div class="embed">
        <h3 class="section-title">Put it on your website</h3>
        <p class="muted small" style="margin:0">Paste this just before <code>&lt;/body&gt;</code> on every page. The bubble appears in the bottom-right corner.</p>
        <pre id="snippet">${esc(snippet)}</pre>
        <button class="btn small secondary" id="copySnip">Copy code</button>
      </div>
    </section>
    <section class="card preview">
      <div class="p-head" id="pHead" style="background:${esc(s.color)}"><div class="av">💬</div><div><strong>${esc(s.title)}</strong><span>Live preview · answers from the site</span></div></div>
      <div class="p-body" id="pBody"></div>
      <form class="p-form" id="pForm"><input id="pInput" maxlength="500" placeholder="Ask what a visitor would ask…" /><button class="btn small" type="submit" style="background:${esc(s.color)}">Send</button></form>
    </section>`;
  renderChat();

  $('copySnip').onclick = () =>
    navigator.clipboard.writeText(snippet).then(() => {
      $('copySnip').textContent = 'Copied ✓';
    });
  $('settings').onsubmit = async (e) => {
    e.preventDefault();
    if (b.demo) {
      // Shared demo: try the settings in the preview without saving them for everyone.
      const starters = $area('sStart')
        .value.split('\n')
        .map((q) => q.trim())
        .filter(Boolean)
        .slice(0, 4);
      const preview = {
        ...b,
        settings: {
          ...b.settings,
          title: $input('sTitle').value.trim() || b.settings.title,
          color: $input('sColor').value,
          greeting: $area('sGreet').value.trim() || b.settings.greeting,
          starters,
        },
      };
      const keep = chat;
      open(preview);
      chat = keep;
      renderChat();
      if (window.uiToast) window.uiToast("Preview updated. Demo settings aren't saved.");
      return;
    }
    try {
      /** @type {{ bot: BotView }} */
      const { bot: nb } = await api(`/api/bots/${b.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          settings: {
            title: $input('sTitle').value,
            color: $input('sColor').value,
            greeting: $area('sGreet').value,
            starters: $area('sStart').value.split('\n'),
          },
        }),
      });
      const keep = chat;
      open(nb);
      chat = keep;
      renderChat();
      loadBots();
    } catch (err) {
      const message = /** @type {Error} */ (err).message;
      if (window.uiToast) window.uiToast(`⚠️ ${message}`, 'bad');
      else alert(message);
    }
  };
  if ($('delBot'))
    $('delBot').onclick = async () => {
      if (!confirm('Delete this chatbot? Websites using its code will stop showing the bubble.')) return;
      await api(`/api/bots/${b.id}`, { method: 'DELETE' }).catch(() => {});
      bot = null;
      $('work').innerHTML =
        '<section class="card empty"><div class="empty-state big"><div class="icon">✦</div><strong>Chatbot deleted</strong></div></section>';
      loadBots();
    };
  $('pForm').onsubmit = (e) => {
    e.preventDefault();
    const q = $input('pInput').value.trim();
    if (q) {
      $input('pInput').value = '';
      ask(q);
    }
  };
}

function renderChat() {
  // Only called with a bot open.
  const s = /** @type {BotView} */ (bot).settings;
  let html = `<div class="m bot">${esc(s.greeting)}</div>`;
  if (!chat.length && s.starters.length)
    html += `<div class="starters">${s.starters.map((q) => `<button type="button">${esc(q)}</button>`).join('')}</div>`;
  for (const m of chat) {
    html +=
      m.role === 'user'
        ? `<div class="m me" style="background:${esc(s.color)}">${esc(m.content)}</div>`
        : `<div class="m bot md">${fmt(m.content)}${m.sources?.length ? `<div class="srcs">${m.sources.map((x) => `<a href="${esc(safeHref(x.url))}" target="_blank" rel="noopener">[${x.n}] ${esc(x.title)}</a>`).join('')}</div>` : ''}</div>`;
  }
  if (busy) html += '<div class="muted small">Typing…</div>';
  $('pBody').innerHTML = html;
  $('pBody')
    .querySelectorAll('.starters button')
    .forEach((node) => {
      const b = /** @type {HTMLButtonElement} */ (node);
      // An element's textContent is always a string.
      b.onclick = () => ask(/** @type {string} */ (b.textContent));
    });
  $('pBody').scrollTop = $('pBody').scrollHeight;
}

/** @param {string} q */
async function ask(q) {
  if (busy || !bot) return;
  busy = true;
  chat.push({ role: 'user', content: q });
  renderChat();
  try {
    // Failed turns stay on screen but are never sent back to the server as conversation.
    const history = chat.filter((m) => !m.failed).map(({ role, content }) => ({ role, content }));
    /** @type {{ answer: string, sources: BotSource[] }} */
    const data = await api(`/api/widget/${bot.id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ messages: history }),
    });
    chat.push({ role: 'assistant', content: data.answer, sources: data.sources });
  } catch (e) {
    chat[chat.length - 1].failed = true; // the question that failed
    chat.push({ role: 'assistant', content: `⚠️ ${/** @type {Error} */ (e).message}`, failed: true });
  } finally {
    busy = false;
    renderChat();
  }
}

// ---------- List ----------
let openedFirst = false;
async function loadBots() {
  try {
    /** @type {{ bots: BotView[] }} */
    const { bots } = await api('/api/bots');
    // A first visit opens the ready-made demo chatbot, so there is something to try straight away.
    if (!bot && !openedFirst && bots.length) {
      openedFirst = true;
      const first = bots.find((b) => b.demo) || bots[0];
      try {
        /** @type {{ bot: BotView }} */
        const answer = await api(`/api/bots/${encodeURIComponent(first.id)}`);
        if (!bot) open(answer.bot);
      } catch {
        // Leave the empty view; the list below still works.
      }
    }
    $('bots').innerHTML = bots.length
      ? bots
          .map(
            (
              b,
            ) => `<li data-id="${esc(b.id)}" class="${bot?.id === b.id ? 'active' : ''}"><button type="button" class="bot-pick"${bot?.id === b.id ? ' aria-current="true"' : ''}>
      <span class="n"><i class="dot" style="background:${esc(b.settings.color)}"></i>${esc(b.profile.name)}</span>
      <span class="muted small">${plural(b.pages.length, 'page')} · ${plural(b.chats, 'question')} · ${ago(b.createdAt)}</span></button></li>`,
          )
          .join('')
      : '<li class="empty-state small"><span>Chatbots you build show up here.</span></li>';
  } catch (e) {
    $('bots').innerHTML = `<li class="error-banner">⚠️ ${esc(/** @type {Error} */ (e).message)}</li>`;
  }
}
$('bots').addEventListener('click', async (e) => {
  const li = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('li[data-id]'));
  if (!li) return;
  try {
    // The list item matched [data-id], so it has one.
    /** @type {{ bot: BotView }} */
    const answer = await api(`/api/bots/${encodeURIComponent(/** @type {string} */ (li.dataset.id))}`);
    open(answer.bot);
    loadBots();
  } catch (err) {
    const message = /** @type {Error} */ (err).message;
    if (window.uiToast) window.uiToast(`⚠️ ${message}`, 'bad');
    else alert(message);
  }
});
loadBots();
