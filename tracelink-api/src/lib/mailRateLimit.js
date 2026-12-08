// Created date: 20261208
// Per-process protection. Account-level reset cooldown is enforced in PostgreSQL.
function rateWindow(limit, windowMs) {
  const entries = new Map();
  let nextSweep = 0;
  return (key) => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [entryKey, entry] of entries) {
        if (entry.until <= now) entries.delete(entryKey);
      }
      nextSweep = now + 60_000;
    }
    let entry = entries.get(key);
    if (!entry || entry.until <= now) {
      if (!entry && entries.size >= 10_000) return false;
      entry = { count: 0, until: now + windowMs };
      entries.set(key, entry);
    }
    if (entry.count >= limit) return false;
    entry.count++;
    return true;
  };
}

module.exports = { rateWindow };
