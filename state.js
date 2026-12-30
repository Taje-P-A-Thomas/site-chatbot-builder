// The chatbot builder's saved data: the bots (settings load with every request; each bot's page
// text, "chunks", is kept in its own row and read only when someone chats with that bot), and how
// the public widget finds a bot (Postgres via lib/store.js).
const { createStore } = require('./lib/store');

const db = createStore('bots', /** @type {BotStoreData} */ ({ bots: [], seeded: false }), {
  lazy: ['chunks', 'botOwners'],
  perAccount: true, // a signed-in member's chatbots are saved to their account
});

/** A bot in this request's own list (the shared demo data, or the signed-in member's workspace). @param {string} id */
const find = (id) => db.data.bots.find((b) => b.id === id);
/** Forget a bot's page text and widget index entry (the bot itself is removed from the list). @param {string} id */
function dropBot(id) {
  db.deleteItem('chunks', id);
  db.deleteItem('botOwners', id);
}
/**
 * A bot for the public widget, which runs on other websites with nobody signed in: this request's
 * own bot, or a member's bot found through the botOwners index (written by the server when the
 * member built it). `elsewhere` is that member's workspace (where its chat count is saved), or
 * null when the bot is in this request's own list.
 * @param {string} id
 * @returns {Promise<{ bot: Bot, elsewhere: string | null } | null>}
 */
async function findForWidget(id) {
  const own = find(id);
  if (own) return { bot: own, elsewhere: null };
  const owner = /** @type {{ workspace?: string } | null} */ (await db.getItem('botOwners', id));
  if (!owner?.workspace) return null;
  const bot = /** @type {Bot | null} */ (await db.getFrom(owner.workspace, 'bots', id));
  return bot ? { bot, elsewhere: owner.workspace } : null;
}

module.exports = { db, find, dropBot, findForWidget };
