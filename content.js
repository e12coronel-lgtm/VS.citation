(function extractMetadata() {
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

  // citation_author tags can appear multiple times — collect all of them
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

  // ── Title ─────────────────────────────────────────────────────────────────
  // citation_title / DC.Title are article-level; og:title is often the site name
  const title =
    getMeta([
      'meta[name="citation_title"]',         // Highwire (APA, Nature, Wiley…)
      'meta[name="DC.Title"]',               // Dublin Core
      'meta[name="dcterms.title"]',
      'meta[property="og:title"]',
      'meta[name="twitter:title"]'
    ]) ||
    getJSONLD('name') ||
    getJSONLD('headline') ||
    // Strip " | Site Name" and " - Site Name" suffixes from tab title
    (document.title ? document.title.replace(/\s*[|\-–—]\s*[^|\-–—]{3,}$/, '').trim() : '') ||
    '';

  // ── Author ────────────────────────────────────────────────────────────────
  // citation_author may repeat per author; join with " and "
  const citationAuthors = getAllMeta('citation_author');
  const author =
    (citationAuthors.length ? citationAuthors.join(' and ') : '') ||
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

  // ── Date ──────────────────────────────────────────────────────────────────
  const date =
    getMeta([
      'meta[name="citation_publication_date"]',  // Highwire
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

  // ── Publisher ─────────────────────────────────────────────────────────────
  const publisher =
    getMeta([
      'meta[name="citation_publisher"]',      // Highwire
      'meta[name="citation_journal_title"]',  // journal name as publisher
      'meta[property="og:site_name"]',
      'meta[name="publisher"]',
      'meta[name="DC.Publisher"]',
      'meta[name="dcterms.publisher"]'
    ]) ||
    getJSONLD('publisher') ||
    window.location.hostname.replace(/^www\./, '') ||
    '';

  // ── URL ───────────────────────────────────────────────────────────────────
  const canonicalEl = document.querySelector('link[rel="canonical"]');
  const url =
    getMeta(['meta[name="citation_abstract_html_url"]', 'meta[name="citation_fulltext_html_url"]']) ||
    (canonicalEl && canonicalEl.href) ||
    window.location.href;

  return { title, author, date, publisher, url };
})();
