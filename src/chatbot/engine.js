// Clark Roofing chatbot — language understanding and booking flow. No DOM access.
(function (root) {
  const { config: C, kb, services } = root.ClarkChat;

  /* ---------- Text normalising and spelling ---------- */
  const ALIAS = { rof: "roof", roff: "roof", rooof: "roof", hial: "hail", haill: "hail", strom: "storm", appt: "appointment", apt: "appointment", tmrw: "tomorrow", tmr: "tomorrow", tommorow: "tomorrow", tomorow: "tomorrow", tues: "tuesday", tue: "tuesday", wed: "wednesday", weds: "wednesday", thu: "thursday", thur: "thursday", thurs: "thursday", fri: "friday", mon: "monday", u: "you", ur: "your", r: "are", pls: "please", plz: "please", wat: "what", hrs: "hours", insurence: "insurance", gaurantee: "guarantee", leek: "leak", leeking: "leaking", comercial: "commercial", quot: "quote", shedule: "schedule", schedual: "schedule", resturant: "restaurant" };
  const VOCAB = "inspection inspections appointment schedule insurance adjuster estimate repair repairs replacement replace damage damaged storm shingles commercial residential industrial emergency leaking leaks silicone coating coatings gutters maintenance warranty financing location address hours price pricing monday tuesday wednesday thursday friday saturday sunday tomorrow morning afternoon january february september october november december cancel restart review confirm change service services licensed insured construction historic building barndominium property business reviews".split(" ");
  const KEEP = new Set("store stone story quite quiet hour house houses houston prices serve server services place chance charge changed cancels leaking leaks roofs damages repaired replaced price hours morning mourning locations located closing coated reviewed preview confirmed insure insurer".split(" "));

  function dist(a, b) { // Damerau-Levenshtein (adjacent swaps count once)
    const d = [];
    for (let i = 0; i <= a.length; i++) { d[i] = [i]; for (let j = 1; j <= b.length; j++) d[i][j] = i ? 0 : j; }
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function spell(w) {
    if (Object.prototype.hasOwnProperty.call(ALIAS, w)) return ALIAS[w];
    if (w.length < 5 || !/^[a-z]+$/.test(w) || KEEP.has(w) || VOCAB.includes(w)) return w;
    const max = w.length >= 8 ? 2 : 1;
    let best = w, bd = max + 1;
    for (const v of VOCAB) { if (Math.abs(v.length - w.length) > max) continue; const x = dist(w, v); if (x < bd) { bd = x; best = v; } }
    return best;
  }
  const norm = (s) => s.toLowerCase().replace(/[’']/g, "").replace(/[–—]/g, "-").replace(/\b([ap])\.\s?m\b\.?/g, "$1m").replace(/[^a-z0-9@:\/\-\s]/g, " ").split(/\s+/).filter(Boolean).map(spell).join(" ");

  /* ---------- Dates (ISO strings, company time zone) ---------- */
  const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const MONTHS = ["jan(?:uary)?", "feb(?:ruary)?", "mar(?:ch)?", "apr(?:il)?", "may", "june?", "july?", "aug(?:ust)?", "sept?(?:ember)?", "oct(?:ober)?", "nov(?:ember)?", "dec(?:ember)?"];
  const toUTC = (iso) => new Date(iso + "T00:00:00Z");
  const isoOf = (d) => d.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = toUTC(iso); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); };
  const dow = (iso) => toUTC(iso).getUTCDay();
  const fmtDate = (iso) => toUTC(iso).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
  function clock(ts) {
    const p = {};
    new Intl.DateTimeFormat("en-US", { timeZone: C.timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).forEach((x) => (p[x.type] = x.value));
    return { iso: `${p.year}-${p.month}-${p.day}`, hour: +p.hour + p.minute / 60 };
  }
  function mk(y, m, d) { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? isoOf(x) : null; }

  function parseDate(t, today, inStep) { // -> { iso } | { err } | { vague, iso } | null
    let m;
    const from = (mo, d, y) => {
      if (y) return mk(y < 100 ? 2000 + y : y, mo, d);
      const yr = +today.slice(0, 4), a = mk(yr, mo, d);
      if (a && a < today) { const b = mk(yr + 1, mo, d); if (b && b <= addDays(today, C.maxDaysAhead)) return b; }
      return a;
    };
    const res = (iso) => (iso ? { iso } : { err: "That doesn't look like a valid calendar date. Please pick a weekday below or type one like “January 12”." });
    if ((m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/))) return res(mk(+m[1], +m[2], +m[3]));
    if ((m = t.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4}|\d{2})\b/))) return res(from(+m[1], +m[2], +m[3]));
    if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})\b/)) && m[0] !== "24/7") return res(from(+m[1], +m[2]));
    for (let i = 0; i < 12; i++) {
      if ((m = t.match(new RegExp(`\\b${MONTHS[i]}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(20\\d\\d))?\\b(?!:)`))) || (m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTHS[i]}(?:\\s+(20\\d\\d))?\\b`)))) return res(from(i + 1, +m[1], m[2] ? +m[2] : 0));
    }
    if (/\byesterday\b|\blast (week|month|monday|tuesday|wednesday|thursday|friday)\b/.test(t)) return { iso: addDays(today, -1) };
    if (/\bday after tomorrow\b/.test(t)) return { iso: addDays(today, 2) };
    if (/\btomorrow\b/.test(t)) return { iso: addDays(today, 1) };
    if (/\b(today|tonight)\b/.test(t)) return { iso: today };
    if ((m = t.match(/\bin (\d{1,2}|two|three|a) (day|week)s?\b/))) return { iso: addDays(today, (({ two: 2, three: 3, a: 1 })[m[1]] || +m[1]) * (m[2] === "week" ? 7 : 1)) };
    if ((m = t.match(/\b(next |this |coming )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/)) || (inStep && (m = t.match(/\b(next |this )?(sat|sun)\b/)))) {
      const want = DAYS.findIndex((d) => d.startsWith(m[2]));
      let diff = (want - dow(today) + 7) % 7;
      if (m[1] === "next ") { const monday = addDays(today, ((8 - dow(today)) % 7) || 7); return { iso: addDays(monday, (want + 6) % 7) }; }
      if (!diff && m[1] !== "this ") diff = 7;
      return { iso: addDays(today, diff) };
    }
    if (/\bnext week\b/.test(t)) return { vague: true, iso: addDays(today, ((8 - dow(today)) % 7) || 7) };
    if (/\b(asap|as soon as possible|earliest|soonest|first available|any ?day)\b/.test(t)) return { soonest: true };
    if ((m = t.match(/\b(?:the )?(\d{1,2})(st|nd|rd|th)\b/)) || (inStep && (m = t.match(/^(\d{1,2})$/)))) {
      let y = +today.slice(0, 4), mo = +today.slice(5, 7);
      for (let i = 0; i < 3; i++) { const x = mk(y, mo, +m[1]); if (x && x >= today) return { iso: x }; if (++mo > 12) { mo = 1; y++; } }
      return res(null);
    }
    return null;
  }

  function parseTime(t, inStep) { // -> { label } | { err } | null
    t = t.replace(/\bgood (morning|afternoon|evening)\b/g, " ").replace(/\b\d{4}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b|\b\d{1,2}\/\d{1,2}\b/g, " ");
    const out = { err: "Our inspection windows fall within office hours, " + C.hours + ". Which window suits you best?" };
    const slotAt = (h) => C.slots.find((s) => h >= s.start && h < s.end);
    const hour = (h, ap) => (ap === "pm" && h < 12 ? h + 12 : ap === "am" && h === 12 ? 0 : !ap && h >= 1 && h <= 6 ? h + 12 : h);
    let m;
    if (/\b(any ?time|whenever|flexible|all day|no preference)\b/.test(t) || (inStep && /\b(any|either)\b/.test(t))) return { label: C.anytime };
    m = t.match(/\b(\d{1,2})(?::\d\d)?\s*(am|pm)?\s*(?:-|to|and)\s*(\d{1,2})(?::\d\d)?\s*(am|pm)?\b/);
    if (m && (m[2] || m[4] || inStep || /\b(between|from)\b/.test(t))) { const s = slotAt(hour(+m[1], m[2])); return s ? { label: s.label } : out; }
    m = t.match(/\b(\d{1,2})(?::(\d\d))?\s*(am|pm)\b/) || t.match(/\b(?:at|around|by|after|before)\s+(\d{1,2})(?::(\d\d))?\b(?!\s*(?:st|nd|rd|th|-|\/))/) || t.match(/\b(\d{1,2}):(\d\d)\b/) || (inStep && t.match(/^\D*(\d{1,2})(?::(\d\d))?\D*$/));
    if (m) {
      const h = hour(+m[1], m[3]), min = +(m[2] || 0);
      if (+m[1] > 23 || min > 59) return inStep ? out : null;
      const s = slotAt(h + min / 60);
      return s ? { label: `${s.label} (around ${((h + 11) % 12) + 1}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"})` } : out;
    }
    if (/\b(noon|midday|lunch\w*)\b/.test(t)) return { label: C.slots[1].label };
    if (/\bmorning\b/.test(t)) return { label: /\blate/.test(t) ? C.slots[1].label : C.slots[0].label };
    if (/\bafternoon\b/.test(t)) return { label: C.slots[2].label };
    if (/\b(evening|night|tonight)\b/.test(t)) return out;
    return null;
  }

  /* ---------- Other details ---------- */
  function parseService(t, inStep) {
    const map = [
      [/\b(hail|storms?|wind damage|tornado)\b/, "Storm / Hail Damage"], [/\b(silicone|coatings?)\b/, "Silicone Coating"], [/\b(metal buildings?|steel buildings?|storage buildings?|barndo\w*)\b/, "Metal Building"], [/\b(acm|facades?|composite panels?)\b/, "ACM Panel Systems"],
      [/\b(new construction|new build)\b/, "New Construction"], [/\b(maintenance|preventative|preventive)\b/, "Preventative Maintenance"], [/\b(historic\w*|restoration)\b/, "Historic Restoration"],
      [/\b(replac\w*|new roof|re ?roof\w*)\b/, "Roof Replacement"], [/\b(repair\w*|leak\w*|fix|patch|missing shingles?|damaged?)\b/, "Roof Repair"],
    ];
    const hit = map.find(([re]) => re.test(t));
    if (hit) return C.services.includes(hit[1]) ? hit[1] : C.otherService;
    return inStep && /\b(other|not sure|unsure|dont know|no idea|general|inspection|check ?up)\b/.test(t) ? C.otherService : null;
  }
  function parseProperty(t, inStep) {
    if (/\b(industrial|factory|warehouse|distribution center|plant)\b/.test(t)) return "Industrial";
    if (/\b(commercial|business|retail|church|school|restaurant|office building|my (office|store|shop)|apartment complex)\b/.test(t) || (inStep && /\b(office|store|shop)\b/.test(t))) return "Commercial";
    if (/\b(residential|residence|home|house|townhome|townhouse|condo|duplex)\b/.test(t)) return "Residential";
    return null;
  }
  function parseInsurance(t, inStep) {
    if (/\b(havent|have not|not yet|didnt|not filed)\b/.test(t) && (inStep || /\bclaim/.test(t))) return "Not filed yet";
    if (inStep) {
      if (/\b(not sure|unsure|maybe|dont know|undecided)\b/.test(t)) return C.insurance[3];
      if (/^(no|nope|none|nah)\b|\b(not using|not filing|without|out of pocket|self pay|myself|no claim|no insurance|cash|not going)\b/.test(t)) return C.insurance[2];
      if (/\b(plan\w*|going to|will|want to|soon|intend\w*|thinking)\b/.test(t)) return C.insurance[1];
      if (/^(yes|yeah|yep|yup)\b|\b(filed|already|open|approved|started|submitted|have)\b/.test(t)) return C.insurance[0];
    } else {
      if (/\b(plan\w*|going|want) to file\b/.test(t)) return C.insurance[1];
      if (/\bfiled\b.*\bclaim|\bclaim\b.*\b(filed|approved|open)\b/.test(t)) return C.insurance[0];
    }
    return null;
  }
  const EMAIL_RE = /[^\s@,;<>()]+@[^\s@,;<>()]+/;
  const validEmail = (e) => /^[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/i.test(e);
  const PHONE_RE = /(?:\+?1[\s.-]*)?\(?\b\d{3}\)?[\s.-]*\d{3}[\s.-]*\d{4}\b/;
  function fmtPhone(s) {
    let d = s.replace(/\D/g, ""); if (d.length === 11 && d[0] === "1") d = d.slice(1);
    return /^[2-9](?!11)\d{2}[2-9](?!11)\d{2}\d{4}$/.test(d) && !/^(\d)\1{9}$/.test(d) ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : null;
  }
  const cityAlt = C.cities.concat(C.otherCities, ["hewitt", "woodway", "bellmead", "lorena", "mcgregor", "robinson", "clifton", "meridian"]).join("|");
  const SUFFIX = "street|st|avenue|ave|road|rd|drive|dr|lane|ln|boulevard|blvd|court|ct|circle|cir|trail|trl|parkway|pkwy|place|pl|terrace|cove|cv";
  const ADDR_RE = new RegExp(`\\b\\d{1,6}\\s+(?:(?:[a-z0-9.'-]+\\s+){1,4}?(?:${SUFFIX})\\b|(?:[nsew]\\.?\\s+)?(?:fm|hwy|highway|county road|cr|loop|interstate|ih)[\\s-]*\\d+)\\.?(?:[\\s,]+(?:apt|unit|suite|ste|#)\\.?\\s*[\\w-]+)?(?:[\\s,]+(?:in\\s+)?(?:${cityAlt})\\b)?(?:(?:[\\s,]+[a-z.]+){0,2}?[\\s,]+(?:tx|texas)\\b)?(?:[\\s,]+\\d{5}(?:-\\d{4})?\\b)?`, "i");
  const ZIP_TAIL = /[\s,]*\b(\d{5})(?:-\d{4})?\s*\.?$/;
  const titled = (s) => (s === s.toLowerCase() || s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_, a, b) => a + b.toUpperCase()) : s);
  const zipOk = (z) => C.zipPrefixes.includes(z.slice(0, 3));
  const zipErr = (z) => `ZIP code ${z} is outside the service area I have on file (${C.areaText}). If that was a typo, just enter it again. Otherwise our office can confirm at ${C.phone}.`;
  function splitAddress(s) {
    let a = s.trim().replace(/^(?:(?:its|it's|it is|my|the|property|address|is|at|located|:)\s+)+/i, ""), zip = null;
    const z = a.match(ZIP_TAIL);
    if (z && z.index > 0) { zip = z[1]; a = a.slice(0, z.index); }
    a = a.replace(/[\s,]+(tx|texas)\.?$/i, "").replace(/[\s,]+$/, "");
    return { address: titled(a), zip };
  }

  /* ---------- Knowledge base ---------- */
  const isQuestion = (raw, t, step) => {
    if (raw.includes("?")) return true;
    const s = t.replace(/^((hi|hello|hey|ok|okay|and|but|also|wait|so|well|quick question|by the way|before that)\s+)+/, "");
    if (step === "name" && s.split(" ").length <= 3) return false;
    return /^(is|are|do|does|did|can|could|will|would|what|whats|when|where|who|why|how|which|should|tell me)\b/.test(s);
  };
  function match(t, ctx, limit) {
    const ranked = kb.map((e) => ({ e, s: e.m.reduce((n, [re, w]) => n + (re.test(t) ? w : 0), 0) })).filter((x) => x.s >= 2.8).sort((a, b) => b.s - a.s);
    return ranked.slice(0, limit || 1).map((x) => ({ id: x.e.id, entry: x.e, text: (x.e.id === "area" && areaAnswer(t, true, true)) || (typeof x.e.a === "function" ? x.e.a(ctx, t) : x.e.a) }));
  }
  function areaAnswer(t, q, anyTopic) {
    const zip = t.match(/(?:^|\bzip(?: code)?(?: is)? |\bin |\bserve |\bto )(\d{5})\b/);
    if (zip) return zipOk(zip[1]) ? `Good news: ${zip[1]} is in our service area.` : zipErr(zip[1]);
    const asks = /\b(serve|service|cover|come to|work in|go to|travel|area|what about|how about|available in|out to)\b/.test(t) || new RegExp(`^(and |in )*(${cityAlt})$`).test(t) || (q && /\b(in|to|near)\b/.test(t));
    if (!asks) return null;
    const has = (list) => list.find((c) => new RegExp(`\\b${c}\\b`).test(t));
    const yes = has(C.cities), other = has(C.otherCities);
    if (yes && (anyTopic || !/\b(how much|cost|price|how long)\b/.test(t))) return `Yes, we serve ${C.site.areas.find((a) => a.toLowerCase().startsWith(yes)) || titled(yes)}.`;
    if (other) return `${titled(other)} isn't specifically listed in our service area, which covers ${C.areaText}. Send me the property ZIP code to check, or call the office at ${C.phone}.`;
    return null;
  }

  // Fallback: search every passage on the website, answering only when the question's key words are really there.
  const STOP = new Set("a an and any are as at be been but by can could did do does for from get give had has have how i if in into is it its me more my of on or our please so some tell than that the their them there they this to up us was we were what when where which who why will with would you your about know much many really just also roof roofing roofs company clark work use used offer".split(" "));
  const stem = (w) => w.replace(/(ings?|ers?|ed|es|s|e)$/, "");
  const words = (x) => x.toLowerCase().replace(/[’']/g, "").match(/[a-z0-9]{2,}/g) || [];
  const INDEX = C.site.passages.map((p) => ({ p, set: new Set(words(p.h + " " + p.t).map(stem)) }));
  function searchSite(raw) {
    const q = [...new Set(words(raw).filter((w) => !STOP.has(w)).map(stem))].filter((w) => w.length > 2);
    if (!q.length) return null;
    const idf = (w) => { const n = INDEX.filter((x) => x.set.has(w)).length; return n ? Math.log(1 + INDEX.length / n) : 0; };
    const best = INDEX.map((x) => { const hit = q.filter((w) => x.set.has(w)); return { p: x.p, cover: hit.length / q.length, s: hit.reduce((n, w) => n + idf(w), 0) }; }).sort((a, b) => b.s - a.s)[0];
    if (!best || best.cover < 0.6 || best.s < 2) return null;
    const page = best.p.page === "index.html" ? "home" : best.p.page.replace(".html", "");
    return `${best.p.h && best.p.h.length < 60 ? "**" + best.p.h.replace(/[.:]$/, "") + ":** " : ""}${best.p.t}\n\nFrom our [${page} page](${best.p.page}).`;
  }

  /* ---------- Booking definition ---------- */
  const FIELDS = {
    service: { label: "Roofing service", words: /\b(service|roofing service|type of work)\b/, ask: "What can we help you with?", err: "Please choose the option that fits best. “Other / Not Sure” is fine too.", chips: () => C.services },
    property: { label: "Property type", words: /\b(property type|type of property|property)\b/, ask: "What type of property is it?", err: "Is it a residential, commercial or industrial property?", chips: () => C.properties },
    date: { label: "Preferred date", words: /\b(date|day)\b/, ask: "Which day would work best for you?", err: "I didn't catch a date. Pick a weekday below, or type something like “next Tuesday” or “1/12”.", widget: "date" },
    time: { label: "Preferred time", words: /\b(time|window|slot)\b/, ask: "Which time window do you prefer?", err: "Please choose one of the time windows below.", widget: "time" },
    name: { label: "Full name", words: /\bname\b/, ask: "What's your full name?", err: "Could you type your first and last name, please?", ph: "First and last name" },
    phone: { label: "Phone number", words: /\b(phone|number|cell|mobile)\b/, ask: "What's the best phone number to reach you?", err: "That doesn't look like a valid US phone number. Please enter 10 digits, like (254) 555-0142.", ph: "(254) 555-0142", type: "tel" },
    email: { label: "Email address", words: /\be ?-?mail\b/, optional: true, ask: "What's your email address? This one's optional.", err: "That email doesn't look right. Please check it (like name@example.com), or skip this step.", ph: "name@example.com", type: "email" },
    address: { label: "Property address", words: /\b(address|street|location)\b/, ask: "What's the property address, including the ZIP code?", err: "Please include the street number and name, like “1200 Main St, Waco 76701”.", ph: "Street, city, ZIP" },
    zip: { label: "ZIP code", words: /\bzip\b/, ask: "And what's the property's 5-digit ZIP code?", err: "Please enter a 5-digit ZIP code, like 76712.", ph: "76712", type: "numeric" },
    insurance: { label: "Insurance claim", words: /\b(insurance|claim)\b/, ask: "Is there an insurance claim for this work?", err: "Has a claim been filed, or are you planning to file one?", chips: () => C.insurance },
    notes: { label: "Additional notes", words: /\bnotes?\b/, optional: true, ask: "Anything else we should know, such as gate codes, pets or where the leak is? This is optional.", ph: "Notes for the estimator" },
  };
  const ORDER = Object.keys(FIELDS);
  const insRelevant = (d) => !d.service || C.insuranceServices.includes(d.service);
  function view(d) {
    const v = (k) => d[k] || "Not provided";
    return [
      ["service", FIELDS.service.label, v("service")], ["property", FIELDS.property.label, v("property")],
      ["date", FIELDS.date.label, d.date ? fmtDate(d.date) : "Not provided"], ["time", FIELDS.time.label, v("time")],
      ["name", FIELDS.name.label, v("name")], ["phone", FIELDS.phone.label, v("phone")], ["email", FIELDS.email.label, v("email")],
      ["address", FIELDS.address.label, d.address ? `${d.address}, TX${d.zip ? " " + d.zip : ""}` : "Not provided"],
      ["insurance", FIELDS.insurance.label, insRelevant(d) ? v("insurance") : "Not applicable"], ["notes", FIELDS.notes.label, v("notes")],
    ];
  }

  // Whole-message matches, so "ok, but change the time" is never taken as consent.
  const YES = /^(yes|yeah|yep|yup|sure|ok|okay|please|sounds good|absolutely|definitely|lets do it|go ahead|of course|i would|id like that|that works|book it)( (yes|please|thanks|sure|lets do it|go ahead|book it|i would|sounds good))*$/;
  const NO = /^(no|nope|nah|not now|not yet|maybe later)( (thanks|thank you|not now|not yet))*$/;
  const CUE = /\b(actually|instead|change|make it|meant|wrong|correction|switch|update|reschedule|move it|sorry|edit)\b/;
  const EDIT = /\b(change|edit|update|modify|switch|reschedule|correct|wrong|different)\b/;
  const CANCEL = /^(please |i want to |i would like to |id like to |can (you|i) )?(cancel|stop|quit|exit|forget it|end)( (the|my|this))?( (booking|appointment|request|inspection|it))?( please)?$/;
  const RESTART = /^(please )?(restart|start over|start again|reset|begin again|new booking|start (a )?new booking)( (the|my|this))?( (booking|chat|conversation|appointment))?( please)?$/;

  const newState = () => ({ mode: null, data: {}, skipped: {}, editing: null, pending: null, last: null, service: null, partial: null, offered: false, misses: 0 });

  function createBot(state, opts) {
    const now = (opts && opts.now) || Date.now;
    let S = Object.assign(newState(), state);
    let out;
    const HOME = C.quick[opts && opts.page] || C.quick.default;
    const say = (text, extra) => out.messages.push(Object.assign({ text }, extra));
    const chips = (...c) => { out.ui = { chips: c.flat().map((x) => (typeof x === "string" ? { label: x } : x)) }; };
    const today = () => clock(now());
    const callChip = { label: "Call the office", href: C.phoneHref };

    const missing = (k) => !(S.data[k] || S.skipped[k] || (k === "insurance" && !insRelevant(S.data)));
    const cur = () => S.editing || ORDER.find(missing) || "review";

    async function slots() { return S.data.date ? services.calendar.getSlots(S.data.date, today()) : C.slots; }
    async function dateErr(iso) {
      const n = today();
      if (iso < n.iso) return "That date has already passed. Which upcoming weekday would you like?";
      if ([0, 6].includes(dow(iso))) return `${fmtDate(iso)} falls on a weekend, and we schedule inspections Monday–Friday. Which weekday works for you?`;
      if (iso > addDays(n.iso, C.maxDaysAhead)) return `I can take requests up to ${C.maxDaysAhead} days ahead. Could you pick a closer date?`;
      if (!(await services.calendar.getSlots(iso, n)).length) return "There are no inspection windows left for that day. Which other weekday works?";
      return null;
    }

    // Ask the current step. `lead` is joined on, so answers flow into the next question.
    async function ask(lead) {
      const k = cur(), f = FIELDS[k], pre = lead ? lead + "\n\n" : "";
      if (k === "review") {
        say(pre + "Here's your inspection request. Does everything look right?", { card: "summary", rows: view(S.data) });
        out.ui = { chips: [{ label: "Confirm Booking", primary: true }, { label: "Edit Information" }, { label: "Cancel Booking" }] };
        return;
      }
      let q = f.ask;
      if (k === "name" && S.partial) q = `Thanks, ${S.partial}! And your last name?`;
      if (k === "address" && S.data.zip && !S.data.address) q = "What's the property's street address and city?";
      if (S.editing) q = q.replace(/^And what/, "What");
      out.ui = { chips: (f.chips ? f.chips() : []).map((label) => ({ label })), widget: f.widget, placeholder: f.ph, inputType: f.type };
      if (k === "date") Object.assign(out.ui, { today: today().iso, max: addDays(today().iso, C.maxDaysAhead), from: S.from || null });
      if (k === "date" && !(await services.calendar.getSlots(today().iso, today())).length) out.ui.today = addDays(today().iso, 1);
      if (k === "time") { q += " These are preferred times, not confirmed availability. Our office will confirm."; out.ui.slots = (await slots()).map((s) => s.label).concat(C.anytime); }
      if (S.editing) out.ui.chips.push({ label: "Keep current answer" });
      else if (f.optional) out.ui.chips.push({ label: "Skip" });
      say(pre + q);
    }

    // Pull every recognisable detail out of a message.
    async function extract(raw, t, step) {
      const v = {}, err = {}, cue = CUE.test(t);
      let rest = raw, m;
      if (step === "notes" && !cue) return { v, err };
      if ((m = rest.match(EMAIL_RE))) { const e = m[0].replace(/[.,!?]+$/, ""); if (validEmail(e)) v.email = e; else err.email = FIELDS.email.err; rest = rest.replace(m[0], " "); }
      if ((m = rest.match(PHONE_RE))) { const p = fmtPhone(m[0]); if (p) v.phone = p; else err.phone = FIELDS.phone.err; rest = rest.replace(m[0], " "); }
      const setZip = (z) => { if (zipOk(z)) v.zip = z; else err.zip = zipErr(z); };
      if ((m = rest.match(ADDR_RE))) { const a = splitAddress(m[0]); v.address = a.address; if (a.zip) setZip(a.zip); rest = rest.replace(m[0], " , "); }
      else if (step === "address") {
        const only = rest.trim().match(/^(?:zip\s*(?:code)?\s*)?(\d{5})(?:-\d{4})?$/i);
        if (only) setZip(only[1]);
        else if (/(^|\s)\d+\w?\s+[a-z0-9]*[a-z]/i.test(rest) && !cue && !isQuestion(raw, t)) { const a = splitAddress(rest); v.address = a.address; if (a.zip) setZip(a.zip); rest = ""; }
      }
      if (!v.zip && !err.zip && (m = rest.match(step === "zip" ? /\b(\d{5})(?:-\d{4})?\b/ : /\bzip\D{0,12}(\d{5})\b/i))) { setZip(m[1]); rest = rest.replace(m[1], " "); }
      if (step === "address" && !cue) return { v, err };

      const stop = "(?=\\s+(?:and|my|phone|at|the|i|with|from|email|number)\\b|[,.;!?]|\\s*$)";
      m = rest.match(new RegExp(`\\b(?:name\\s+is|name['’]s|name:)\\s+([a-z][a-z'’.-]*(?:\\s+[a-z][a-z'’.-]*){0,3}?)${stop}`, "i"))
        || rest.match(new RegExp(`\\b(?:[Ii]\\s+am|[Ii]['’]?m|[Tt]his is)\\s+([A-Z][a-zA-Z'’-]+(?:\\s+[A-Z][a-zA-Z'’.-]*){0,3})${stop}`));
      if (m) { const n = titled(m[1].trim()); if (/\s/.test(n)) v.name = n; else v._first = n; rest = rest.replace(m[0], " "); }

      const nt = norm(rest);
      if (step === "name" && !m && !cue) {
        const words = rest.replace(/^\s*(it's|its|it is|sure|yes|ok)[\s,]+/i, "").replace(/[\s,.!]+/g, " ").trim();
        const dateOnly = /^(next |this |on )*(sunday|monday|tuesday|wednesday|thursday|friday|saturday|tomorrow|today)$/.test(nt);
        if (words && !dateOnly && /^[\p{L}][\p{L}'’.\s-]*$/u.test(words) && words.split(" ").length <= 4 && !/\b(roof\w*|leak|hail|dont|no|not|none|why|what|help|skip|yes|hello|hi|thanks|thank|book|call|me|my|phone|number|please|can|you|want|need)\b/i.test(words)) {
          const n = titled(words);
          if (/\s/.test(n)) v.name = n; else v._first = n;
          return { v, err };
        }
      }
      const dt = parseDate(nt, today().iso, step === "date");
      if (dt) {
        if (dt.err) err.date = dt.err;
        else if (dt.vague) { S.from = dt.iso; err.date = "Next week works. Which day?"; }
        else {
          let iso = dt.iso;
          if (dt.soonest) { iso = today().iso; while (await dateErr(iso)) iso = addDays(iso, 1); }
          const e = await dateErr(iso);
          if (e) err.date = e; else v.date = iso;
        }
      }
      const tm = parseTime(nt, step === "time" && !(v.date || err.date));
      if (tm) { if (tm.err) err.time = tm.err; else v.time = tm.label; }
      const open = (k) => step === k || cue || !S.data[k];
      let x;
      if (open("service") && (x = parseService(nt, step === "service"))) v.service = x;
      if (open("property") && (x = parseProperty(nt, step === "property"))) v.property = x;
      if (open("insurance") && (x = parseInsurance(nt, step === "insurance"))) v.insurance = x;
      if (step === "phone" && !v.phone && !err.phone && /\d{5,}/.test(rest.replace(/\D/g, ""))) err.phone = FIELDS.phone.err;
      if (step === "zip" && !v.zip && !err.zip && /^\W*\d+\W*$/.test(rest)) err.zip = FIELDS.zip.err;
      return { v, err };
    }

    // Store details; returns short acknowledgements and problems.
    async function apply({ v, err }, step) {
      const ack = [], bad = Object.values(err);
      if (v._first) {
        if (step === "name" && S.partial) v.name = S.partial.toLowerCase() === v._first.toLowerCase() ? S.partial : `${S.partial} ${v._first}`;
        else if (step === "name" || !S.data.name) S.partial = v._first;
        delete v._first;
      }
      if (v.name) S.partial = null;
      if (v.address && !v.zip && S.data.address) delete S.data.zip; // new address needs its own ZIP
      if (err.zip) delete S.data.zip;
      for (const k of ORDER) if (v[k]) {
        const changed = S.data[k] && S.data[k] !== v[k];
        S.data[k] = v[k]; delete S.skipped[k];
        const shown = k === "date" ? fmtDate(v[k]) : v[k];
        if (changed) ack.push(`updated your ${FIELDS[k].label.toLowerCase()} to ${shown}`);
        else if (k !== step || k === "date") ack.push(shown);
        if (k === S.editing) S.editing = null;
      }
      if (v.date) S.from = null;
      if (S.data.date && S.data.time && S.data.time !== C.anytime) {
        const ok = (await slots()).some((s) => S.data.time.startsWith(s.label));
        if (!ok) { delete S.data.time; bad.push("That time window has already passed for the day you picked."); }
      }
      return { ack: ack.length ? `Got it: ${ack.join(", ")}.` : v.name && S.data.name ? `Thanks, ${S.data.name.split(" ")[0]}!` : "", bad };
    }

    async function startBooking(raw, t) {
      const hint = S.service;
      Object.assign(S, { mode: "booking", data: {}, skipped: {}, editing: null, pending: null, partial: null, offered: false, from: null });
      const e = raw ? await extract(raw, t, "start") : { v: {}, err: {} };
      if (!e.v.service && hint) e.v.service = hint;
      const r = await apply(e, "start");
      await ask([`I'd be happy to set up your free roof inspection. Feel free to ask me questions along the way.`, r.ack, ...r.bad].filter(Boolean).join(" "));
    }
    function endBooking() { S = Object.assign(newState(), { last: S.last }); }

    async function confirm(updateId) {
      const e = await dateErr(S.data.date);
      if (e) { delete S.data.date; delete S.data.time; return ask(e); }
      if (!(S.data.time === C.anytime || (await slots()).some((s) => S.data.time.startsWith(s.label)))) { delete S.data.time; return ask("That time window has already passed."); }
      const d = Object.assign({}, S.data);
      if (!insRelevant(d)) d.insurance = "Not applicable";
      if (!updateId) {
        const dup = await services.store.findDuplicate(d);
        if (dup) {
          S.pending = { type: "dup", id: dup.id };
          const same = dup.date === d.date && dup.time === d.time;
          say(`You already have a request for this property and service: **${dup.id}** on ${fmtDate(dup.date)}, ${dup.time}. I haven't created a duplicate.` + (same ? "" : " Would you like to update it with your new details?"));
          return chips(same ? [] : { label: `Update ${dup.id}`, primary: true }, "Edit Information", "Cancel Booking");
        }
      }
      const booking = Object.assign(updateId ? { id: updateId } : {}, d, { status: "Requested", submittedAt: new Date(now()).toISOString() });
      let res; try { res = await services.store.save(booking); } catch (x) { res = { ok: false }; }
      if (!res.ok) {
        say(`Your browser wouldn't let me save this request (its storage may be full or blocked). Your details are still here, so you can try again or download a copy. You can also call us at ${C.phone}.`);
        out.ui = { chips: [{ label: "Try Again", primary: true }, { label: "Download My Details", action: "download-draft" }, { label: "Edit Information" }, callChip] };
        S.pending = { type: "retry", id: updateId || null };
        return;
      }
      const b = res.booking;
      endBooking();
      say(`Thank you, ${b.name}! Your free roof inspection request has been saved successfully in this demo.\n\nBooking Reference: **${b.id}**\n\nThis is a demo, so no real appointment is confirmed. In the live version, our office team will receive your request and contact you to confirm your appointment.`, { card: "success", booking: b, rows: view(b) });
      let mail = null; try { mail = await services.notifier.notifyOffice(b, emailRows(b)); } catch (x) { /* booking is saved; the email is secondary */ }
      if (mail) say("Here's a preview of the email our office would receive.", { card: "email", mail });
      chips("Start a new booking", "Ask a question");
    }

    const editMenu = () => { S.pending = { type: "edit" }; say("What would you like to change?"); chips(ORDER.filter((k) => k !== "zip" && !(k === "insurance" && !insRelevant(S.data))).map((k) => FIELDS[k].label), "Back to summary"); };
    const fieldFrom = (t) => ["zip", "email", "property", "address", "date", "time", "name", "phone", "service", "insurance", "notes"].find((k) => FIELDS[k].words.test(t) && !(k === "property" && /address/.test(t)));

    async function booking(raw, t) {
      const step = cur(), f = FIELDS[step];
      if (CANCEL.test(t) || t === "cancel booking") { S.pending = { type: "cancel" }; say("Are you sure you want to cancel this booking? Your answers will be cleared."); return chips("Yes, cancel it", "Keep my booking"); }
      if (RESTART.test(t)) { S.service = null; endBooking(); return startBooking(); }
      if (/^(review|summary|show( me)?( my)? (details|summary|answers|info\w*|booking)|review( my)? (details|answers|booking|info\w*))$/.test(t) && step !== "review") { say("Here's what I have so far.", { card: "summary", rows: view(S.data) }); return ask(); }
      if (S.editing && /^(keep( it| my| current)*( answer| booking)?|never ?mind|go back|back|back to summary)$/.test(t)) { S.editing = null; return ask(); }
      if (/^(go )?back$|^previous( question| step)?$/.test(t)) {
        const prev = ORDER.slice(0, step === "review" ? ORDER.length : ORDER.indexOf(step)).filter((k) => S.data[k] || S.skipped[k]).pop();
        if (prev) S.editing = prev;
        return ask();
      }
      if (step === "review") {
        if (/^(yes )?(confirm\w*|submit|(it |everything |that )?looks? (good|right|great|correct)|correct|all good|perfect|thats (right|correct))( (it|this|booking|my booking|the booking|please|thanks))*$/.test(t) || YES.test(t)) return confirm();
        if (NO.test(t) || t === "edit information" || t === "edit") return editMenu();
      }
      if (/^(edit|change|edit information|change (my|an)? ?(answers?|details|info\w*|something))$/.test(t)) return editMenu();
      const editF = (EDIT.test(t) || step === "review") && !(step === "notes" && t.split(" ").length > 8) ? fieldFrom(t) : null;

      if (f && /^(skip|pass|skip (this|it|that|for now)|prefer not( to( say)?)?)$/.test(t) || (f && f.optional && /^(no|nope|none|no thanks|nothing( else)?|na|n\/a|no notes?|no email|i dont have (one|an email)|thats (it|all)|done|next|continue|confirm|submit)$/.test(t))) {
        if (f.optional) { S.skipped[step] = true; delete S.data[step]; S.editing = null; return ask("No problem."); }
        return ask("I do need this one to complete your request.");
      }

      const q = isQuestion(raw, t, step) && !(step === "notes" && t.split(" ").length > 12);
      const area = q && areaAnswer(t, q), hits = q ? (area ? [{ id: "area", text: area }] : match(t, S, raw.split("?").length > 2 || / and /.test(t) ? 2 : 1)) : [];
      const got = await extract(raw, t, step);
      const has = Object.keys(got.v).length, bad = Object.keys(got.err).length;
      if (hits.length) {
        S.last = hits[0].id;
        const keep = {};
        for (const k of ["phone", "email", "address", "name", "zip"].concat(["hours", "area"].includes(hits[0].id) ? [] : ["date", "time"])) if (got.v[k]) keep[k] = got.v[k];
        const r = await apply({ v: keep, err: {} }, step);
        return ask([hits.map((h) => h.text).join("\n\n"), r.ack].filter(Boolean).join("\n\n"));
      }
      if (has || bad) {
        S.misses = 0;
        if (editF && got.err[editF]) S.editing = editF;
        const r = await apply(got, step);
        const lead = [r.ack, ...r.bad].filter(Boolean).join(" ");
        if (bad && got.err.zip && cur() === "zip") { await ask(lead); out.ui.chips.push({ label: "Change address" }, callChip); const m = out.messages[out.messages.length - 1]; m.text = lead; return; }
        if (r.bad.length && FIELDS[cur()] && got.err[cur()]) { await ask(); out.messages[out.messages.length - 1].text = lead; return; }
        return ask(lead);
      }
      if (editF) { S.editing = editF; return ask(); }
      if (step === "notes") { S.data.notes = raw.slice(0, 500); S.editing = null; delete S.skipped.notes; return ask("Thanks, I've added that."); }
      if (/^(thanks|thank you|hi|hello|hey|ok|okay|great|cool)\b/.test(t) && t.split(" ").length < 4) return ask("You're all set to continue.");
      if (!q && !["name", "address"].includes(step)) { const h = match(t, S)[0]; if (h) { S.last = h.id; return ask(h.text); } }
      if (q) { const a = searchSite(raw) || await services.ai.answer(raw, S).catch(() => null); return ask(a || `I couldn't find that on our website. Our office can help at ${C.phone}.`); }
      if (step === "review") { await ask(); out.messages[out.messages.length - 1].text = "You can confirm this request, edit any detail or cancel it."; return; }
      await ask(); out.messages[out.messages.length - 1].text = f.err || f.ask;
    }

    async function pending(raw, t) { // true when handled
      const p = S.pending; S.pending = null;
      if (p.type === "cancel") {
        if (YES.test(t) || /^(yes )?cancel/.test(t)) { endBooking(); S.service = null; say("Your booking has been cancelled and nothing was saved. I'm here if you need anything else."); chips("Book a free inspection", "Ask a question"); return true; }
        if (NO.test(t) || /^(keep|continue)/.test(t)) { await ask("Great, let's pick up where we left off."); return true; }
      }
      if (p.type === "edit") {
        if (/^(back|back to summary|never ?mind|nothing)/.test(t)) { await ask(); return true; }
        const k = fieldFrom(t);
        if (k && t.split(" ").length <= 5 && !raw.includes("?") && !/\d/.test(t)) { S.editing = k; await ask(); return true; }
      }
      if (p.type === "dup" && (/^update/.test(t) || YES.test(t))) { await confirm(p.id); return true; }
      if (p.type === "retry" && (/^(try|retry)/.test(t) || YES.test(t))) { await confirm(p.id); return true; }
      return false;
    }

    function wantsBooking(t, q) {
      if (/\byour schedule\b|\bon schedule\b|\b(status|existing)\b/.test(t)) return false;
      if (/\b(book|schedule|reserve|arrange)\b/.test(t)) return true;
      if (/^(a |free |roof |my )*(inspection|appointment|estimate|quote)s?( please)?$/.test(t)) return true;
      if (/^(do|does|is|are|what|how|why)\b/.test(t)) return false;
      if (/\b(need|want|like|get|request|have|looking for|set up|make|interested in)\b.*\b(inspection|appointment|estimate|quote|proposal)\b/.test(t)) return true;
      return /\b(inspect|look at|check) (my|our|the) roof\b|\b(come (out|by|look|check)|send (someone|somebody|a |an ))\b/.test(t);
    }

    async function general(raw, t) {
      const q = isQuestion(raw, t);
      const ref = raw.match(/\b[a-z]{2,4}-\d{4,}\b/i);
      if (ref || /\b(my|existing) (booking|appointment|request|inspection)\b.*|\bbooking status\b/.test(t) && !/\b(book|schedule)\b/.test(t)) {
        const all = await services.store.list(), b = ref ? all.find((x) => x.id === ref[0].toUpperCase()) : all[all.length - 1];
        if (b) say(`Request **${b.id}** is saved in this demo for ${fmtDate(b.date)}, ${b.time}. To change or cancel a submitted request, please call the office at ${C.phone}.`, { card: "summary", rows: view(b) });
        else say(`I couldn't find ${ref ? ref[0].toUpperCase() : "a booking"} saved in this browser. Our office can help at ${C.phone}.`);
        return chips("Book a free inspection", "Ask a question");
      }
      const greet = /^(hi|hello|hey|howdy|good (morning|afternoon|evening)|greetings|yo)\b/;
      const body = t.replace(greet, "").replace(/^\s*(there|yall|team)\b/, "").trim();
      if (greet.test(t) && (!body || /^how are you/.test(body))) { say("Hello! How can I help with your roof today? Ask me anything, or I can book a free inspection."); return chips(HOME); }
      if (/^(thanks|thank you|thx|ty|appreciate)\b/.test(t)) { say("You're welcome! Is there anything else I can help with?"); return chips("Book a free inspection", "Business hours"); }
      if (/^(bye|goodbye|see you|have a (good|great))\b/.test(t)) { say(`Thanks for stopping by! For roof emergencies, call ${C.phone} any time.`); return chips("Book a free inspection"); }
      if (/^(ask a question|help|menu|options|question)$/.test(t)) { say("Of course. What would you like to know?"); return chips(HOME); }
      if (RESTART.test(t)) return startBooking();
      if (S.offered && YES.test(t)) return startBooking(raw, t);
      if (S.offered && !q && /^(yes|yeah|sure)\b/.test(t) && !/\bbut\b/.test(t)) return startBooking(raw, t);
      if (S.offered && NO.test(t)) { S.offered = false; say("No problem. What else can I help you with?"); return chips(HOME.slice(1)); }
      if (wantsBooking(t, q)) return startBooking(raw, t);

      const area = areaAnswer(body || t, q);
      let hits = area ? [{ id: "area", text: area }] : match(t, S, raw.split("?").length > 2 || (q && / and /.test(t)) ? 2 : 1);
      if (!hits.length && S.last && /\b(more|details|explain|elaborate|go on|what else)\b/.test(t)) {
        const e = kb.find((x) => x.id === S.last);
        hits = [{ id: S.last, text: (e && e.more) || `That's what I have confirmed on that topic. For specifics, our office is happy to help at ${C.phone}.` }];
      }
      if (hits.length) {
        S.misses = 0; S.last = hits[0].id;
        const h = hits.find((x) => x.entry && x.entry.service), offer = hits[0].entry && hits[0].entry.offer;
        S.service = parseService(t) && !["free", "pricing", "included"].includes(hits[0].id) ? parseService(t) : h ? h.entry.service : S.service;
        S.offered = true;
        say(hits.map((x) => x.text).join("\n\n") + (offer ? " " + offer : ""));
        const next = { hail: ["Do you help with insurance?"], storm: ["Do you help with insurance?"], replacement: ["How long does it take?", "How much does it cost?"], repair: ["How much does it cost?"], insurance: ["What's included in the inspection?"], area: ["Business hours"], hours: ["Service areas"] }[S.last] || ["Ask a question"];
        chips({ label: "Book a free inspection", primary: true }, next);
        if (S.last === "emergency") out.ui.chips.unshift(callChip);
        return;
      }
      const a = searchSite(raw) || await services.ai.answer(raw, S).catch(() => null);
      if (a) { say(a); return chips("Book a free inspection"); }
      S.misses++;
      say(q || S.misses > 1 ? `I couldn't find that on our website, and I don't want to guess. Our office can help at ${C.phone} or ${C.email}.` : "I'm not sure I understood. Could you rephrase that, or choose a topic below?");
      chips(HOME.slice(0, 4), callChip);
    }

    function emailRows(b) {
      const r = Object.fromEntries(view(b).map(([k, , v]) => [k, v]));
      return [["Booking reference", b.id], ["Customer name", r.name], ["Phone number", r.phone], ["Email address", r.email], ["Roofing service", r.service], ["Property type", r.property], ["Property address", r.address], ["Preferred date and time", `${r.date}, ${r.time}`], ["Insurance claim status", r.insurance], ["Additional notes", r.notes],
        ["Submitted", new Date(b.submittedAt).toLocaleString("en-US", { timeZone: C.timeZone, dateStyle: "long", timeStyle: "short" }) + " (Central)"]];
    }

    return {
      get state() { return S; },
      welcome() { out = { messages: [], ui: {} }; say(`Welcome to ${C.company}! I'm the virtual assistant for this website. Ask me about our roofing services, projects, insurance help or service areas, or I can book your free roof inspection. How can I help?`); chips(HOME); return out; },
      async handle(raw) {
        out = { messages: [], ui: {} };
        raw = String(raw).trim().slice(0, 600);
        const t = norm(raw);
        if (S.pending && (await pending(raw, t))) return out;
        if (S.mode === "booking") await booking(raw, t); else await general(raw, t);
        return out;
      },
    };
  }

  Object.assign(root.ClarkChat, { createBot, view, fmtDate, addDays, dow });
})(typeof window !== "undefined" ? window : globalThis);
