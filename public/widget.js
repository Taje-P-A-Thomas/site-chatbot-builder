/*
 * Website chatbot widget, built by the AI Website Chatbot Builder.
 * Add to any website, just before </body>:
 *   <script src="https://YOUR-APP.vercel.app/widget.js" data-bot="BOT_ID" defer></script>
 * Optional: data-open="true" to start open.
 */
(function () {
  const script = /** @type {HTMLScriptElement | null} */ (
    document.currentScript || document.querySelector('script[src*="widget.js"][data-bot]')
  );
  if (!script || window.__siteBotWidget) return;
  window.__siteBotWidget = true;
  const base = new URL(script.src, location.href).origin;
  const botId = encodeURIComponent(script.dataset.bot || '');
  const key = `sitebot-${botId}`;
  /** @type {{ role: 'user' | 'assistant', content: string, sources?: BotSource[] }[]} */
  let history = [];
  try {
    history = JSON.parse(sessionStorage.getItem(key) || '[]').slice(-20);
  } catch (e) {
    history = [];
  }

  // If the bot's settings can't be loaded (network hiccup, server busy), still show the bubble with
  // plain defaults: questions go to the same bot, and any error shows inside the chat.
  const fallback = {
    title: 'Ask us a question',
    greeting: 'Hi! Ask me anything about this website.',
    starters: [],
    color: '#65a30d',
  };
  fetch(`${base}/api/widget/${botId}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(r)))
    .then(
      (d) => (d && d.bot ? d.bot : fallback),
      () => fallback,
    )
    .then((bot) => mount({ ...fallback, ...bot, starters: Array.isArray(bot.starters) ? bot.starters : [] }));

  /** @param {{ title: string, greeting: string, starters: string[], color: string }} bot */
  function mount(bot) {
    const c = /^#[0-9a-f]{6}$/i.test(bot.color) ? bot.color : '#65a30d';
    const css = `
    .sb-btn{position:fixed;right:22px;bottom:22px;width:60px;height:60px;border-radius:50%;border:0;background:${c};color:#fff;font-size:26px;box-shadow:0 10px 28px ${c}66,0 2px 6px rgba(0,0,0,.18);cursor:pointer;z-index:2147483000;transition:transform .2s}
    .sb-btn:hover{transform:translateY(-2px) scale(1.04)}
    .sb-panel{position:fixed;right:22px;bottom:94px;width:370px;max-width:calc(100vw - 24px);height:560px;max-height:calc(100vh - 120px);background:#fff;border-radius:20px;box-shadow:0 24px 64px rgba(10,14,28,.28);display:none;flex-direction:column;overflow:hidden;z-index:2147483000;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#0f1424}
    .sb-panel.open{display:flex;animation:sb-in .25s ease}
    @keyframes sb-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
    .sb-head{background:${c};color:#fff;padding:15px 16px;display:flex;align-items:center;gap:10px}
    .sb-head strong{font-size:15px;display:block}.sb-head span{font-size:12px;opacity:.85}
    .sb-x{margin-left:auto;background:rgba(255,255,255,.18);border:0;color:#fff;width:30px;height:30px;border-radius:9px;cursor:pointer;font-size:14px}
    .sb-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f6f7fa}
    .sb-m{max-width:86%;padding:9px 12px;border-radius:15px;font-size:14px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}
    .sb-md{white-space:normal}.sb-md p{margin:0 0 6px}.sb-md p:last-child,.sb-md ul:last-child,.sb-md ol:last-child{margin-bottom:0}.sb-md ul,.sb-md ol{margin:2px 0 6px;padding-left:20px}.sb-md li{margin:2px 0}
    .sb-in{background:#fff;border:1px solid #e6e8ef;align-self:flex-start;border-bottom-left-radius:4px}
    .sb-out{background:${c};color:#fff;align-self:flex-end;border-bottom-right-radius:4px}
    .sb-src{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
    .sb-src a{font-size:11.5px;color:${c};background:${c}14;border-radius:999px;padding:2px 8px;text-decoration:none}
    .sb-starters{display:flex;flex-wrap:wrap;gap:6px}
    .sb-starters button{border:1px solid ${c}55;background:#fff;color:#0f1424;border-radius:999px;padding:6px 10px;font-size:12.5px;cursor:pointer}
    .sb-dots{align-self:flex-start;color:#5f6880;font-size:13px;padding:6px 4px}
    .sb-form{display:flex;gap:8px;padding:10px;border-top:1px solid #eef0f5;background:#fff}
    .sb-form input{flex:1;border:1px solid #e6e8ef;border-radius:999px;padding:10px 14px;font-size:14px;outline:none}
    .sb-form input:focus{border-color:${c}}
    .sb-form button{border:0;background:${c};color:#fff;border-radius:999px;padding:0 16px;font-weight:600;cursor:pointer}
    .sb-foot{font-size:10.5px;color:#5f6880;text-align:center;padding:0 0 8px;background:#fff}`;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    const btn = el('button', 'sb-btn', '💬');
    btn.setAttribute('aria-label', `Chat with ${bot.title}`);
    const panel = el('div', 'sb-panel');
    const head = el('div', 'sb-head');
    const t = el('div');
    t.append(el('strong', '', bot.title), el('span', '', 'Answers from this website'));
    const x = el('button', 'sb-x', '✕');
    x.setAttribute('aria-label', 'Close chat');
    head.append(t, x);
    const body = el('div', 'sb-body');
    const form = el('form', 'sb-form');
    const input = el('input');
    input.placeholder = 'Ask a question…';
    input.maxLength = 500;
    form.append(input, el('button', '', 'Send'));
    panel.append(head, body, form, el('div', 'sb-foot', 'AI assistant · may make mistakes'));
    document.body.append(panel, btn);

    /** @param {boolean} open */
    const toggle = (open) => {
      panel.classList.toggle('open', open);
      if (open) setTimeout(() => input.focus(), 50);
    };
    btn.onclick = () => toggle(!panel.classList.contains('open'));
    x.onclick = () => toggle(false);

    add('assistant', bot.greeting);
    history.forEach((m) => add(m.role, m.content, m.sources));
    if (!history.length && bot.starters.length) {
      const s = el('div', 'sb-starters');
      bot.starters.forEach((q) => {
        const b = el('button', '', q);
        b.type = 'button';
        b.onclick = () => {
          s.remove();
          send(q);
        };
        s.append(b);
      });
      body.append(s);
    }
    // script was checked at the top (mount() runs only after that).
    if (/** @type {HTMLScriptElement} */ (script).dataset.open === 'true') toggle(true);

    form.onsubmit = (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (q) {
        input.value = '';
        send(q);
      }
    };
    let busy = false;
    /** @param {string} q */
    async function send(q) {
      if (busy) return;
      busy = true;
      add('user', q);
      history.push({ role: 'user', content: q });
      const dots = el('div', 'sb-dots', 'Typing…');
      body.append(dots);
      body.scrollTop = body.scrollHeight;
      try {
        const r = await fetch(`${base}/api/widget/${botId}/chat`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })) }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || 'Something went wrong.');
        history.push({ role: 'assistant', content: data.answer, sources: data.sources });
        add('assistant', data.answer, data.sources);
      } catch (err) {
        history.pop();
        add('assistant', `Sorry, ${/** @type {Error} */ (err).message}`);
      } finally {
        dots.remove();
        busy = false;
        try {
          sessionStorage.setItem(key, JSON.stringify(history.slice(-20)));
        } catch (e) {
          /* private mode */
        }
      }
    }
    /** @param {unknown} s */
    const esc = (s) =>
      String(s).replace(
        /[&<>"']/g,
        (c) =>
          /** @type {Record<string, string>} */ ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;',
          })[c],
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

    /**
     * @param {string} role  "user" or "assistant"
     * @param {string} text
     * @param {BotSource[]} [sources]
     */
    function add(role, text, sources) {
      const m = el('div', `sb-m ${role === 'user' ? 'sb-out' : 'sb-in'}`, role === 'user' ? text : '');
      if (role !== 'user') {
        m.classList.add('sb-md');
        m.innerHTML = md(text);
      } // escaped first, fixed tags only
      if (sources && sources.length) {
        const s = el('div', 'sb-src');
        sources.forEach((src) => {
          let href;
          try {
            href = new URL(src.url, base).href;
          } catch (e) {
            return;
          }
          if (!/^https?:/.test(href)) return;
          const a = el('a', '', `[${src.n}] ${src.title}`);
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener';
          s.append(a);
        });
        m.append(s);
      }
      body.append(m);
      body.scrollTop = body.scrollHeight;
    }
  }
  /**
   * @template {keyof HTMLElementTagNameMap} K
   * @param {K} tag
   * @param {string} [cls]
   * @param {string} [text]
   * @returns {HTMLElementTagNameMap[K]}
   */
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
})();
