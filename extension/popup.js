(async () => {
  const [tab] = await browser.tabs.query({active:true, currentWindow:true});
  const site = siteFor(tab.url);
  const enabled = document.querySelector("#enabled");
  const allowed = document.querySelector("#allowed");
  const output = document.querySelector("output");
  const prefs = await browser.storage.local.get(defaults);
  const domain = exclusion(site, prefs.excluded) || site;
  document.querySelector("strong").textContent = domain || "Системная страница";
  enabled.checked = prefs.enabled;
  allowed.checked = Boolean(site && !exclusion(site, prefs.excluded));
  allowed.disabled = !site;
  const modes = document.querySelectorAll("[name=mode]");
  for (const input of modes) input.checked = input.value === prefs.mode;

  async function status() {
    output.textContent = !enabled.checked ? "Обработка выключена" :
      !site ? "Недоступно на этой странице" :
      !allowed.checked ? "Сайт в исключениях" :
      await browser.runtime.sendMessage({tabId:tab.id});
  }

  document.addEventListener("change", async ({target}) => {
    if (target === enabled) await browser.storage.local.set({enabled:enabled.checked});
    else if (target === allowed) {
      const {excluded} = await browser.storage.local.get(defaults);
      await browser.storage.local.set({excluded:allowed.checked ?
        excluded.filter(item => !exclusion(site, [item])) : [...new Set([...excluded, domain])]});
    } else await browser.storage.local.set({mode:target.value});
    status();
  });
  status();
  setInterval(status, 500);
})();
