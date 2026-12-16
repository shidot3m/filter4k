// Arbitrate across documents without exposing site preferences to page scripts.
const tabs = new Map();
let settings = defaults;

function select(tab) {
  let best;
  const allowed = settings.enabled && !exclusion(tab.site, settings.excluded);
  for (const frame of tab.frames) {
    if (allowed && frame.score > (best?.score ?? 0)) best = frame;
  }
  for (const frame of tab.frames) {
    const mode = frame === best ? settings.mode : null;
    if (frame.mode !== mode) {
      frame.mode = mode;
      frame.status = "Подготовка";
      frame.port.postMessage(mode);
    }
  }
  tab.selected = best;
}

async function refresh() {
  settings = await browser.storage.local.get(defaults);
  tabs.forEach(select);
}
browser.storage.onChanged.addListener(refresh);
refresh();

browser.runtime.onConnect.addListener(port => {
  const sender = port.sender.tab;
  if (!sender) return;
  const tab = tabs.get(sender.id) || {frames:new Set(), site:siteFor(sender.url || "about:blank")};
  tabs.set(sender.id, tab);
  const frame = {port, score:0};
  tab.frames.add(frame);
  port.onMessage.addListener(({score, status}) => {
    if (score !== undefined) frame.score = score;
    if (status) frame.status = status;
    select(tab);
  });
  port.onDisconnect.addListener(() => {
    tab.frames.delete(frame);
    if (!tab.frames.size) tabs.delete(sender.id);
    else select(tab);
  });
});

browser.tabs.onUpdated.addListener((id, change) => {
  const tab = tabs.get(id);
  if (tab && change.url) {
    tab.site = siteFor(change.url);
    select(tab);
  }
});
browser.runtime.onMessage.addListener(({tabId}) =>
  Promise.resolve(tabs.get(tabId)?.selected?.status || "Ожидание видео"));
