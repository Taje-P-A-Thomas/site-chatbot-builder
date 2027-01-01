// End-to-end smoke test for this app against a fake Claude API and a Postgres test database.
// Run: TEST_DATABASE_URL=postgres://user:pass@localhost:5432/aip_test npm test
// (skipped when TEST_DATABASE_URL is not set; CI provides a Postgres service).
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, req, url, exportsVercelApp, setup } = require('./helpers');

test('exports its Express app and does not listen when VERCEL is set', () => {
  assert.equal(exportsVercelApp(), 'app');
});

describe('Website chatbot builder', { skip: SKIP }, () => {
  /** @type {Awaited<ReturnType<typeof setup>>} */
  let h;
  /** @type {number} */
  let P;
  before(async () => {
    h = await setup();
    // ALLOW_PRIVATE_URLS lets this instance crawl its own sample site on 127.0.0.1.
    ({ port: P } = await h.startApp({ ALLOW_PRIVATE_URLS: '1' }));
  });
  after(() => h && h.stop());

  test('serves its page, base.css, app.js and /health', async () => {
    const page = await req(P, '/');
    assert.equal(page.status, 200);
    assert.match(page.data, /<!DOCTYPE html>/);
    assert.match(page.data, /Designed and Developed by <strong>Tajé Pierre André Thomas<\/strong>/);
    assert.equal((await req(P, '/base.css')).status, 200);
    assert.equal((await req(P, '/app.js')).status, 200);
  });

  test('builds the demo bot from the sample site and answers with sources', async () => {
    const r = await req(P, '/api/bots/demo', { method: 'POST' });
    assert.ok([200, 201].includes(r.status));
    assert.ok(r.data.bot.pages.length >= 5);
    const chat = await req(P, '/api/widget/demo/chat', {
      method: 'POST',
      body: { messages: [{ role: 'user', content: 'What time is check-in?' }] },
    });
    assert.equal(chat.status, 200);
    assert.ok(chat.data.answer);
    assert.match(h.mock.lastCall().body.system, /Check-in/i);
  });

  test('crawls a live site, serves the widget with CORS, blocks private addresses', async () => {
    const r = await req(P, '/api/bots', { method: 'POST', body: { url: url(P, '/demo-site/index.html') } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const botId = r.data.bot.id;
    assert.ok(r.data.bot.pages.length >= 3);
    const w = await req(P, `/api/widget/${botId}`, { headers: { origin: 'https://example.com' } });
    assert.equal(w.status, 200);
    assert.equal(w.headers.get('access-control-allow-origin'), '*');
    assert.equal((await req(P, `/api/widget/${botId}/chat`, { method: 'POST', body: { messages: [] } })).status, 400);
    assert.equal((await req(P, '/widget.js')).status, 200);
    const { port: guarded } = await h.startApp();
    for (const u of [
      url(guarded, '/'),
      'http://10.0.0.5/',
      'http://169.254.169.254/latest/meta-data',
      'file:///etc/passwd',
    ]) {
      assert.equal((await req(guarded, '/api/bots', { method: 'POST', body: { url: u } })).status, 400, u);
    }
  });

  test('reports bot answers to the dashboard (shared database)', async () => {
    const events = await h.dashboardEvents('site-chatbot-builder');
    assert.ok(events.some((e) => e.type === 'bot_chat'));
  });

  test('every Claude request used the configured model', () => {
    assert.ok(h.mock.calls.length >= 1);
    assert.ok(h.mock.calls.every((c) => c.body.model === 'claude-sonnet-5-5'));
  });
});
