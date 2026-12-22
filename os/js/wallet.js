/* =====================================================================================
   OASIS CREDITS (OC)  ·  one currency for every world
   - One balance per player, shared by all worlds (no per-world wallets).
   - Every change is a ledger entry with a unique id, so the same reward can never be paid twice
     (idempotent: earn(…, key) with a key that was already used does nothing).
   - Worlds may price things differently, but they all charge and pay through this one ledger.
   SANDBOX: credits are virtual, non-redeemable, have no cash value, and cannot be bought or withdrawn.
   Each O-Account has its own wallet (see account.js). They are stored in this browser for now; in v0.3 the ledger moves to the OASIS server, which will
   be the only thing allowed to change balances.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var KEY = OASIS.account ? OASIS.account.key('wallet.v1') : 'wallet.v1';   // one wallet per O-Account
  var MAX_TX = 400;

  function load() {
    var w = OASIS.store.get(KEY, null);
    if (!w || typeof w.balance !== 'number' || !Array.isArray(w.tx)) w = { balance: 0, tx: [], keys: {}, earned: 0, spent: 0 };
    w.keys = w.keys || {};
    return w;
  }
  var w = load();
  function save() { if (w.tx.length > MAX_TX) w.tx = w.tx.slice(-MAX_TX); OASIS.store.set(KEY, w); OASIS.emit('wallet', OASIS.wallet.summary()); }

  function record(amount, reason, world, key) {
    var t = { id: key || ('tx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7)), at: Date.now(), amount: amount, reason: String(reason).slice(0, 80), world: world || 'oasis' };
    w.tx.push(t);
    if (key) w.keys[key] = 1;
    w.balance += amount;
    if (amount > 0) w.earned += amount; else w.spent -= amount;
    save();
    return t;
  }

  OASIS.wallet = {
    symbol: 'OC',
    balance: function () { return w.balance; },
    history: function (n) { return w.tx.slice(-(n || 30)).reverse(); },
    summary: function () { return { balance: w.balance, earned: w.earned, spent: w.spent, count: w.tx.length }; },
    /* earn: whole positive amounts only; key makes it once-only (e.g. 'discover:neon-city') */
    earn: function (amount, reason, world, key) {
      amount = Math.floor(amount);
      if (!(amount > 0) || amount > 100000) return null;
      if (key && w.keys[key]) return null;
      return record(amount, reason, world, key);
    },
    /* spend: refuses (returns null) if the balance is too low; never goes negative */
    spend: function (amount, reason, world, key) {
      amount = Math.floor(amount);
      if (!(amount > 0) || amount > w.balance) return null;
      if (key && w.keys[key]) return null;
      return record(-amount, reason, world, key);
    },
    has: function (key) { return !!w.keys[key]; },
    reload: function () { w = load(); OASIS.emit('wallet', OASIS.wallet.summary()); },
    format: function (n) { return Math.round(n).toLocaleString('en-IN') + ' OC'; }
  };

  /* starting grant + daily check-in */
  OASIS.wallet.earn(1000, 'Welcome to OASIS', 'oasis', 'welcome');
  OASIS.wallet.earn(50, 'Daily check-in', 'oasis', 'daily:' + OASIS.util.today());

  /* other open OASIS tabs/windows stay in sync */
  window.addEventListener('storage', function (e) { if (e.key === 'oasis.' + KEY) OASIS.wallet.reload(); });
})(window.OASIS);
