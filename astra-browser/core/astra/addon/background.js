"use strict";
/* Тема при запуске и усыпление неиспользуемых вкладок. */
async function restoreTheme() {
  const { theme } = await browser.storage.local.get("theme");
  applyTheme(theme || THEMES[0]);
}

async function sleepTabs(force = false) {
  const [{ sleepMin = 10 }, state] = await Promise.all([
    browser.storage.local.get("sleepMin"),
    browser.astra.state(),
  ]);
  const minutes = state.economy ? Math.min(5, sleepMin || 5) : sleepMin;
  if (!force && !minutes) return 0;
  const limit = Date.now() - minutes * 60000;
  const tabs = await browser.tabs.query({ active: false, discarded: false });
  const idle = tabs.filter(
    tab => !tab.audible && !tab.pinned && !tab.sharingState?.camera && !tab.sharingState?.microphone &&
      tab.status === "complete" && /^https?:/.test(tab.url) && (force || tab.lastAccessed < limit)
  );
  if (idle.length) await browser.tabs.discard(idle.map(tab => tab.id));
  return idle.length;
}

browser.alarms.create("sleep", { periodInMinutes: 1 });
browser.alarms.onAlarm.addListener(() => { sleepTabs(); });
browser.runtime.onMessage.addListener(msg => (msg === "sleep-now" ? sleepTabs(true) : undefined));
browser.runtime.onStartup.addListener(restoreTheme);
browser.runtime.onInstalled.addListener(restoreTheme);
browser.astra.onPick.addListener(id => { const t = THEMES.find(x => x.id === id); if (t) pickTheme(t); });
