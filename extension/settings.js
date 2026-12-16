const defaults = {enabled:true, mode:"A+A", excluded:[]};

function siteFor(url = "about:blank") {
  const page = new URL(url);
  return ["http:", "https:"].includes(page.protocol) ? page.hostname.replace(/^www\./, "") : "";
}

function exclusion(site, excluded) {
  return excluded.find(domain => site === domain || site.endsWith("." + domain));
}
