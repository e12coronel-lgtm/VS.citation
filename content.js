(async function extractMetadata() {
  function getMeta(selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (!el) continue;
        const val = el.getAttribute('content') || el.getAttribute('datetime') || el.textContent;
        if (val && val.trim()) return val.trim();
      } catch (e) { /* invalid selector */ }
    }
    return '';
  }

  // Collects all values for a repeated meta name (e.g. citation_author).
  function getAllMeta(name) {
    const els = document.querySelectorAll(`meta[name="${name}"]`);
    const vals = [];
    for (const el of els) {
      const v = (el.getAttribute('content') || '').trim();
      if (v) vals.push(v);
    }
    return vals;
  }

  function getJSONLD(key) {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const s of scripts) {
      try {
        const data = JSON.parse(s.textContent);
        const items = Array.isArray(data['@graph']) ? data['@graph'] : [data];
        for (const item of items) {
          if (!item[key]) continue;
          const val = item[key];
          if (typeof val === 'string') return val;
          if (Array.isArray(val) && val[0]) {
            return val[0].name || val[0]['@id'] || String(val[0]);
          }
          if (typeof val === 'object' && val !== null) {
            return val.name || val['@id'] || '';
          }
        }
      } catch (e) { /* malformed JSON-LD */ }
    }
    return '';
  }

  // Returns true if a title candidate is good enough to use.
  function isTitleGood(candidate, publisherHint, hostnameHint) {
    if (!candidate || candidate.length < 5) return false;
    const lower = candidate.toLowerCase();
    const junk = ['loading', 'fulltext', 'pdf viewer', 'untitled'];
    if (junk.some(w => lower.includes(w))) return false;
    if (publisherHint && lower === publisherHint.toLowerCase()) return false;
    if (publisherHint && publisherHint.toLowerCase().includes(lower)) return false;
    if (hostnameHint && lower.includes(hostnameHint.toLowerCase())) return false;
    return true;
  }

  function attempt() {
    // ── Publisher (resolved first so title filter can use it) ─────────────
    const publisher =
      getMeta([
        'meta[name="citation_publisher"]',
        'meta[property="og:site_name"]',
        'meta[name="publisher"]',
        'meta[name="DC.Publisher"]',
        'meta[name="dcterms.publisher"]'
      ]) ||
      getJSONLD('publisher') ||
      window.location.hostname.replace(/^www\./, '') ||
      '';

    const hostname = window.location.hostname.replace(/^www\./, '');

    // ── Title ─────────────────────────────────────────────────────────────
    // Each candidate is passed through the quality filter; first passing
    // value wins.
    const titleCandidates = [
      getMeta([
        'meta[name="citation_title"]',
        'meta[name="DC.Title"]',
        'meta[name="dcterms.title"]',
        'meta[property="og:title"]',
        'meta[name="twitter:title"]'
      ]),
      getJSONLD('name'),
      getJSONLD('headline'),
      // DOM fallbacks for JS-rendered pages
      (document.querySelector('h1[itemprop="headline"]') || { textContent: '' }).textContent.trim(),
      (document.querySelector('h1[itemprop="name"]')     || { textContent: '' }).textContent.trim(),
      (document.querySelector('article h1')              || { textContent: '' }).textContent.trim(),
      (document.querySelector('[role="main"] h1')        || { textContent: '' }).textContent.trim(),
      (document.querySelector('h1')                      || { textContent: '' }).textContent.trim(),
      // document.title with trailing " | Site" suffix stripped
      (document.title ? document.title.replace(/\s*[|\-\u2013\u2014]\s*[^|\-\u2013\u2014]{3,}$/, '').trim() : '')
    ];

    const title = titleCandidates.find(c => isTitleGood(c, publisher, hostname)) || '';

    // ── Author (returned as array; popup.js joins for display) ────────────
    const citationAuthors = getAllMeta('citation_author');
    let authors = [];
    if (citationAuthors.length) {
      authors = citationAuthors;
    } else {
      const single =
        getMeta([
          'meta[name="citation_authors"]',
          'meta[name="DC.Creator"]',
          'meta[name="dcterms.creator"]',
          'meta[name="author"]',
          'meta[property="article:author"]',
          '[itemprop="author"] [itemprop="name"]',
          '[itemprop="author"]'
        ]) ||
        getJSONLD('author') ||
        '';
      if (single) authors = [single];
    }

    // ── Date ──────────────────────────────────────────────────────────────
    const date =
      getMeta([
        'meta[name="citation_publication_date"]',
        'meta[name="citation_date"]',
        'meta[name="citation_year"]',
        'meta[property="article:published_time"]',
        'meta[name="date"]',
        'meta[name="DC.Date"]',
        'meta[name="dcterms.date"]',
        'time[datetime]'
      ]) ||
      getJSONLD('datePublished') ||
      '';

    // ── URL ───────────────────────────────────────────────────────────────
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    const url =
      getMeta(['meta[name="citation_abstract_html_url"]', 'meta[name="citation_fulltext_html_url"]']) ||
      (canonicalEl && canonicalEl.href) ||
      window.location.href;

    // ── Academic fields ───────────────────────────────────────────────────
    const journal = getMeta(['meta[name="citation_journal_title"]']) || '';

    const doiRaw =
      getMeta(['meta[name="citation_doi"]', 'meta[name="DC.Identifier"]']) || '';
    const doi = doiRaw.startsWith('10.') ? doiRaw : (doiRaw.includes('10.') ? doiRaw.slice(doiRaw.indexOf('10.')) : '');

    const volume    = getMeta(['meta[name="citation_volume"]'])    || '';
    const issue     = getMeta(['meta[name="citation_issue"]'])     || '';
    const firstPage = getMeta(['meta[name="citation_firstpage"]']) || '';
    const lastPage  = getMeta(['meta[name="citation_lastpage"]'])  || '';

    return { title, authors, date, publisher, url, journal, doi, volume, issue, firstPage, lastPage };
  }

  // Poll up to 8 times (800ms) waiting for JS-rendered metadata to appear.
  const MAX_RETRIES = 8;
  const RETRY_DELAY = 100;

  function hasCitationMeta() {
    return !!document.querySelector('meta[name="citation_title"]');
  }

  let result = attempt();
  const hostname = window.location.hostname.replace(/^www\./, '');

  for (let i = 0; i < MAX_RETRIES; i++) {
    const titleGood = isTitleGood(result.title, result.publisher, hostname);
    if (titleGood || hasCitationMeta()) break;
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
    result = attempt();
  }

  return result;
})();
