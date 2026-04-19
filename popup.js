// Maps radio value → CSL style name and file
const CSL_STYLES = {
  mla:     { name: 'modern-language-association', file: 'modern-language-association.csl' },
  chicago: { name: 'chicago-author-date',         file: 'chicago-author-date.csl' },
  ieee:    { name: 'ieee',                         file: 'ieee.csl' }
};

// ── UI helpers ────────────────────────────────────────────────────────────────

function showStatus(msg) {
  const el = document.getElementById('status-bar');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2200);
}

function showError(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideError() {
  document.getElementById('error-msg').classList.add('hidden');
}

// ── Parsing helpers ──────────────────────────────────────────────────────────

// "Last, First" | "First Last" | "A and B" | "A; B"
function parseAuthors(raw) {
  if (!raw || !raw.trim()) return [];
  const segments = raw.split(/\s+and\s+|;\s*/i).map(s => s.trim()).filter(Boolean);
  return segments.map(name => {
    if (name.includes(',')) {
      const [family, ...rest] = name.split(',').map(s => s.trim());
      return { family, given: rest.join(' ') };
    }
    const parts = name.split(/\s+/);
    if (parts.length === 1) return { family: parts[0], given: '' };
    return { family: parts[parts.length - 1], given: parts.slice(0, -1).join(' ') };
  });
}

// Accepts ISO 8601, "2024-03-15", "March 15, 2024", "2024"
function parseDate(raw) {
  if (!raw || !raw.trim()) return null;

  // ISO 8601: 2024-03-15T... or 2024-03 or 2024
  const iso = raw.match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/);
  if (iso) {
    const parts = [parseInt(iso[1], 10)];
    if (iso[2]) parts.push(parseInt(iso[2], 10));
    if (iso[3]) parts.push(parseInt(iso[3], 10));
    return { 'date-parts': [parts] };
  }

  // "Month DD, YYYY" or "Month YYYY"
  const months = ['january','february','march','april','may','june',
                  'july','august','september','october','november','december'];
  const named = raw.match(/([a-zA-Z]+)\s+(\d{1,2})?,?\s*(\d{4})/);
  if (named) {
    const mIdx = months.indexOf(named[1].toLowerCase());
    if (mIdx !== -1) {
      const parts = [parseInt(named[3], 10), mIdx + 1];
      if (named[2]) parts.push(parseInt(named[2], 10));
      return { 'date-parts': [parts] };
    }
  }

  return null;
}

function todayCSL() {
  const d = new Date();
  return { 'date-parts': [[d.getFullYear(), d.getMonth() + 1, d.getDate()]] };
}

// ── Form ──────────────────────────────────────────────────────────────────────

function getFieldValues() {
  return {
    title:     document.getElementById('f-title').value.trim(),
    author:    document.getElementById('f-author').value.trim(),
    date:      document.getElementById('f-date').value.trim(),
    publisher: document.getElementById('f-publisher').value.trim(),
    url:       document.getElementById('f-url').value.trim()
  };
}

function populateFields(meta) {
  if (!meta) return;
  const authorStr = Array.isArray(meta.authors)
    ? meta.authors.join(' and ')
    : (meta.author || '');
  document.getElementById('f-title').value     = meta.title     || '';
  document.getElementById('f-author').value    = authorStr;
  document.getElementById('f-date').value      = meta.date      || '';
  document.getElementById('f-publisher').value = meta.publisher || '';
  document.getElementById('f-url').value       = meta.url       || '';
}

// ── CSL template loading ──────────────────────────────────────────────────────

async function ensureCSLTemplate(styleDef) {
  const cslConfig = Cite.plugins.config.get('@csl');
  if (cslConfig.templates.data[styleDef.name]) return; // already registered

  const url = chrome.runtime.getURL(`csl/${styleDef.file}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load CSL file: ${styleDef.file} (${res.status})`);
  const xml = await res.text();
  cslConfig.templates.add(styleDef.name, xml);
}

// ── Citation generation ───────────────────────────────────────────────────────

function buildCSLData(fields) {
  const data = {
    id:   'togurt-easycite-1',
    type: 'webpage',
    title: fields.title || 'Untitled',
    URL:   fields.url   || '',
    accessed: todayCSL()
  };

  const authors = parseAuthors(fields.author);
  if (authors.length) data.author = authors;

  const issued = parseDate(fields.date);
  if (issued) data.issued = issued;

  if (fields.publisher) data.publisher = fields.publisher;

  return data;
}

async function generateCitation() {
  hideError();
  const output  = document.getElementById('citation-output');
  const copyBtn = document.getElementById('copy-btn');
  const format  = document.querySelector('input[name="fmt"]:checked').value;
  const fields  = getFieldValues();

  output.classList.add('loading');
  output.value = '';
  copyBtn.disabled = true;

  try {
    const cslData = buildCSLData(fields);
    let template;

    if (format === 'apa') {
      template = 'apa';
    } else {
      const styleDef = CSL_STYLES[format];
      await ensureCSLTemplate(styleDef);
      template = styleDef.name;
    }

    const cite = new Cite(cslData);
    const text = cite.format('bibliography', {
      format:   'text',
      template,
      lang:     'en-US'
    });

    output.value = text.trim();
    output.classList.remove('loading');
    copyBtn.disabled = false;
  } catch (err) {
    output.classList.remove('loading');
    showError('Could not generate citation: ' + err.message);
  }
}

// ── Clipboard ─────────────────────────────────────────────────────────────────

async function copyToClipboard() {
  const text = document.getElementById('citation-output').value;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch (_) {
    // Fallback for edge cases where Clipboard API is unavailable
    const ta = document.getElementById('citation-output');
    ta.removeAttribute('readonly');
    ta.select();
    document.execCommand('copy');
    ta.setAttribute('readonly', '');
  }
  showStatus('Copied to clipboard!');
}

// ── Metadata extraction from active tab ──────────────────────────────────────

async function extractFromTab() {
  let tab;
  try {
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  } catch (err) {
    showError('Could not access the current tab.');
    return;
  }

  if (!tab || !tab.id) {
    showError('No active tab found.');
    return;
  }

  const url = tab.url || '';
  if (url.startsWith('chrome://') || url.startsWith('chrome-extension://') ||
      url.startsWith('about:') || url.startsWith('edge://')) {
    showError('Cannot extract metadata from browser internal pages.');
    return;
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files:  ['content.js']
    });
    const meta = results?.[0]?.result;
    populateFields(meta || {});
    await generateCitation();
  } catch (err) {
    showError('Could not read page metadata — fill in the fields manually.');
    await generateCitation();
  }
}

// ── Boot ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  // Format radio change → regenerate
  document.querySelectorAll('input[name="fmt"]').forEach(r =>
    r.addEventListener('change', generateCitation)
  );

  // Field blur → regenerate
  ['f-title', 'f-author', 'f-date', 'f-publisher', 'f-url'].forEach(id =>
    document.getElementById(id).addEventListener('blur', generateCitation)
  );

  // Copy button
  document.getElementById('copy-btn').addEventListener('click', copyToClipboard);

  // Extract metadata and generate initial citation
  await extractFromTab();
});
