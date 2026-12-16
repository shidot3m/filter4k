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
// Static content scripts only run on navigation. Attach to existing pages once
// they become active, including the tab open during installation.
const attaching = new Map();
function attach(tabId) {
  if (tabs.has(tabId)) return;
  if (attaching.has(tabId)) return attaching.get(tabId);
  const task = (async () => {
    const tab = await browser.tabs.get(tabId);
    if (!tab.active || tab.status !== "complete" || !siteFor(tab.url)) return;
    for (const file of browser.runtime.getManifest().content_scripts[0].js) {
      if (tabs.has(tabId)) break;
      await browser.tabs.executeScript(tabId, {file, allFrames:true, matchAboutBlank:true});
    }
  })().catch(() => "Нет доступа к странице").finally(() => attaching.delete(tabId));
  attaching.set(tabId, task);
  return task;
}

browser.runtime.onInstalled.addListener(async () => {
  for (const tab of await browser.tabs.query({active:true})) attach(tab.id);
});
browser.tabs.onActivated.addListener(({tabId}) => { attach(tabId); });
browser.runtime.onMessage.addListener(async ({tabId}) => {
  const error = await attach(tabId);
  if (!tabs.has(tabId)) return error || "Обновите вкладку с видео";
  return tabs.get(tabId).selected?.status || "Ожидание видео";
});
