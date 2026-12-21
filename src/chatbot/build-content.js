// Reads the website's HTML and writes site-content.js, the chatbot's source of facts.
// Run after editing any page:  node src/chatbot/build-content.js
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../.."), OUT = path.join(__dirname, "site-content.js");
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", copy: "©", "#39": "'" };
const txt = (h) => h.replace(/<[^>]+>/g, " ").replace(/&(#?\w+);/g, (m, k) => ENT[k] ?? m).replace(/\s+/g, " ").replace(/ ([.,!?])/g, "$1").trim();
const all = (s, re) => [...s.matchAll(re)];
const uniq = (a) => [...new Set(a)];

const pages = {};
for (const f of fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")).sort())
  pages[f] = fs.readFileSync(path.join(ROOT, f), "utf8").replace(/<!--[\s\S]*?-->|<(script|style|svg)\b[\s\S]*?<\/\1>/g, "");
const html = Object.values(pages).join("\n"), text = txt(html), home = pages["index.html"] || Object.values(pages)[0];
const first = (re, s = text) => (s.match(re) || [])[1] || null;
const radios = (n) => uniq(all(html, new RegExp(`<input[^>]*type="radio"[^>]*name="${n}"[^>]*value="([^"]+)"`, "g")).map((m) => txt(m[1])));

const site = {
  name: first(/©[^A-Z]*([A-Z][^.]*)\. All rights reserved/),
  phone: { href: first(/href="(tel:[^"]+)"/, home), text: first(/(\(\d{3}\) \d{3}-\d{4})/) },
  sms: first(/Text(?: line)?: (\(\d{3}\) \d{3}-\d{4})/),
  email: first(/href="mailto:([^"?]+)"/, home),
  address: first(/(\d+ [A-Z][\w ]+, [A-Z][\w ]+, [A-Z]{2} \d{5})/),
  hours: first(/Hours<\/p>\s*<p[^>]*>([^<]+)/, html)?.replace(/\s*·\s*/, " "),
  since: first(/Since (\d{4})/),
  license: first(/License # (\w+)/),
  rating: first(/(\d\.\d) · \d+ Google reviews/), reviewCount: first(/\d\.\d · (\d+) Google reviews/),
  areas: all(first(/Service areas<\/h3>([\s\S]*?)<\/div>/, html) || "", /<span[^>]*>([^<]+)/g).map((m) => txt(m[1])),
  application: first(/href="([^"]+)"[^>]*>(?:Employment Application)/, html),
  form: { services: radios("service"), properties: radios("property"), times: radios("time") },
  services: all(pages["services.html"] || "", /<section[^>]*?(?: id="([\w-]+)")?[^>]*>((?:(?!<\/section>)[\s\S])*?<ul[\s\S]*?)<\/section>/g).map((m) => ({
    id: m[1] || null, name: txt(first(/<h2[^>]*>([\s\S]*?)<\/h2>/, m[2]) || ""), text: txt(first(/<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/, m[2]) || ""),
    items: all(m[2], /<li[^>]*>([\s\S]*?)<\/li>/g).map((x) => txt(x[1])),
  })),
  faq: all(html, /<button[^>]*data-acc[^>]*>([\s\S]*?)<\/button>\s*<div[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/g).map((m) => ({ q: txt(m[1]), a: txt(m[2]) })),
  team: [], brands: [], projects: [], passages: [],
};
// People: contact page rows carry a direct line; other pages may list extra names.
for (const m of all(html, /<span[^>]*>[A-Z]{2}<\/span>\s*(?:<div[^>]*>\s*)?<p[^>]*>([^<]+)<\/p>\s*<p[^>]*>([^<]+)<\/p>(?:\s*<a[^>]*href="(tel:[^"]+)"[^>]*>([\s\S]*?)<\/a>)?/g)) {
  const name = txt(m[1]), p = site.team.find((x) => x.name === name) || (site.team.push({ name, role: txt(m[2]) }), site.team.at(-1));
  if (m[3]) { p.href = m[3]; p.phone = txt(m[4]).replace(/^(\d{3})[ -]/, "($1) "); }
}
site.brands = uniq(all(first(/Manufacturer certifications[\s\S]*?<\/p>([\s\S]*?)<\/section>/, html) || "", /alt="([^"]+)"/g).map((m) => txt(m[1])));
site.projects = all(html, /data-cat="(\w+)"[^>]*data-caption="([^"]+)"/g).map((m) => ({ type: m[1], name: txt(m[2]) })).filter((p, i, a) => !/^residential roof project/i.test(p.name) && a.findIndex((x) => x.name === p.name) === i);
// Every heading (or short label) followed by a sentence becomes searchable.
const seen = new Set();
for (const [page, raw] of Object.entries(pages)) {
  let h = "";
  const main = raw.replace(/<(header|footer|form)\b[\s\S]*?<\/\1>/g, "").replace(/<button[^>]*data-acc[\s\S]*?<\/button>\s*<div[^>]*>[\s\S]*?<\/div>/g, "");
  for (const m of all(main, /<(h[1-4]|p)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    const t = txt(m[2]);
    if (m[1] !== "p" || t.length < 25) { h = t; continue; }
    if (!/[.!?]$/.test(t) || /^(0|—.*)$/.test(h) || /^[“"]/.test(t) || seen.has(t) || /\(\d{3}\)|https?:/.test(t)) continue;
    seen.add(t); site.passages.push({ page, h, t });
  }
}

const missing = ["name", "email", "address", "hours", "since", "license", "rating"].filter((k) => !site[k])
  .concat(site.phone.text && site.phone.href ? [] : "phone", ["areas", "services", "faq", "team", "projects"].filter((k) => !site[k].length), ["services", "properties", "times"].filter((k) => !site.form[k].length).map((k) => "form." + k));
if (missing.length) { console.error("Not updated. Couldn't find on the website: " + missing.join(", ")); process.exit(1); }
fs.writeFileSync(OUT, `// GENERATED from the website's HTML by build-content.js. Do not edit by hand.\n(typeof window !== "undefined" ? window : globalThis).ClarkChatSite = ${JSON.stringify(site, null, 1)};\n`);

// Hand-worded answers name the site phrases they rely on; flag any that disappeared.
require(OUT); require("./config.js");
const flat = (s) => s.toLowerCase(), hay = flat(text);
let bad = 0;
for (const e of globalThis.ClarkChat.kb) for (const s of e.src || []) if (!hay.includes(flat(s))) { bad++; console.warn(`Review answer "${e.id}" in config.js: "${s}" is no longer on the website.`); }
if (!/^Mon\s*–\s*Fri/.test(site.hours)) console.warn("Office days changed: update the weekday picker (ui.js) and weekend check (engine.js).");
console.log(`site-content.js updated: ${site.services.length} services, ${site.faq.length} FAQs, ${site.team.length} people, ${site.projects.length} projects, ${site.brands.length} brands, ${site.passages.length} passages. ${bad ? bad + " answer(s) to review." : "All answers are backed by the website."}`);
