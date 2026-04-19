# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Git workflow

Commit after each logically complete change (one feature, one bugfix, one refactor), not after every file edit.

Use conventional commit prefixes:

- `feat:` new user-visible functionality
- `fix:` bug fixes
- `refactor:` internal restructuring with no behavior change
- `docs:` CLAUDE.md, comments, README
- `chore:` icons, config, tooling

Never commit if the extension fails to load or if manual smoke testing is broken. Push feature-branch commits freely, but ask before pushing to main or doing anything that would require a force-push.

## Editing conventions

- Prefer full file replacements over incremental diffs when rewriting a file.
- Never use em dashes anywhere: not in code, comments, commit messages, UI strings, or documentation.
- No emojis in UI strings unless explicitly asked.
- Use minimum necessary permissions in `manifest.json`. If a change would require adding `host_permissions` or broadening match patterns, flag it and explain the tradeoff before adding.

## Loading the extension

There is no build step. Load directly in Chrome:

1. Navigate to `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and select this directory
4. After any code change, click the reload button on the extension card

## Regenerating icons

Icons are generated from `generate-icons.js` using the `canvas` package:

```bash
npm install canvas        # one-time setup
node generate-icons.js    # writes icons/icon{16,48,128}.png
```

## File map

| File | Purpose |
|---|---|
| `popup.html` / `popup.css` | Extension popup UI and styles |
| `popup.js` | Form logic, CSL pipeline, clipboard |
| `content.js` | Metadata extraction; runs in page context, not extension context |
| `lib/cite-init.js` | Browserify shim that exposes `Cite` globally from the bundle |
| `lib/citation.min.js` | Bundled Citation.js (pre-built, do not edit) |
| `csl/` | MLA, Chicago, IEEE style files; APA is built into Citation.js |
| `generate-icons.js` | Icon generator; requires one-time `npm install canvas` |

## Architecture

### Execution model

The extension has two separate execution contexts that never share a runtime:

- **Popup context** (`popup.html` → `popup.js`): runs in the extension's own page. Owns the UI, citation formatting, and clipboard.
- **Page context** (`content.js`): injected into the active tab on demand via `chrome.scripting.executeScript`. Returns a plain metadata object; has no access to extension APIs.

`content.js` is not declared as a `content_scripts` entry in `manifest.json` -- it is injected programmatically each time the popup opens so it can return a value directly via the `results` array.

### Citation pipeline

```
content.js (injected into tab)
  └─ scrapes <meta>, JSON-LD, <link rel="canonical">
  └─ returns { title, author, date, publisher, url }

popup.js: populateFields() -> buildCSLData() -> generateCitation()
  └─ APA: built into citation-js, no CSL file needed
  └─ MLA / Chicago / IEEE: CSL file fetched lazily from csl/ via chrome.runtime.getURL(),
       registered into Cite.plugins.config.get('@csl').templates, then cached for the session
```

### Citation.js bundling

`lib/citation.min.js` is a pre-built Browserify bundle that exposes `require()` globally. `lib/cite-init.js` calls `require('citation-js')` to pull the entry point out of that bundle and assign it to `window.Cite`. Both scripts must be loaded before `popup.js`.

### Metadata priority (content.js)

Each field uses a priority-ordered fallback chain:

- **Title**: `citation_title` -> `DC.Title` -> `og:title` -> JSON-LD `name`/`headline` -> `document.title` (with ` | Site Name` suffix stripped)
- **Author**: repeated `citation_author` tags joined with ` and ` -> `DC.Creator` -> `author` meta -> JSON-LD
- **Date**: Highwire `citation_publication_date` -> `article:published_time` -> `DC.Date` -> JSON-LD `datePublished`
- **Publisher**: `citation_publisher` -> `citation_journal_title` -> `og:site_name` -> `hostname`
- **URL**: Highwire canonical meta -> `<link rel="canonical">` -> `window.location.href`

### Author / date parsing (popup.js)

`parseAuthors()` handles "Last, First", "First Last", multi-author strings delimited by ` and ` or `;`.
`parseDate()` handles ISO 8601, `YYYY-MM-DD`, `Month DD, YYYY`, and bare `YYYY`.

## Testing checklist

Before any change ships, verify clean output across all four formats (APA, MLA, Chicago, IEEE) on these URLs:

1. **Wikipedia** -- any article, e.g. `en.wikipedia.org/wiki/Citation`
2. **Major news** -- e.g. a New York Times or BBC article
3. **Nature or PubMed** -- e.g. `nature.com/articles/...` or a PubMed abstract
4. **arXiv** -- e.g. `arxiv.org/abs/...`
5. **PsycNet fulltext** (stress case) -- e.g. `psycnet.apa.org/fulltext/...`; expect degraded title extraction due to SPA hydration

Test against this list, not just the page currently open.

## Known limitations and open work

### Citation type is always `webpage`

All citations are hardcoded as CSL type `webpage` in `buildCSLData()`, even for journal articles. Academic fields (DOI, journal, volume, issue, pages, ISSN) are not extracted from page metadata or mapped to CSL yet. This is a planned workstream -- do not silently patch it with partial data.

### SPA pre-hydration titles

Sites like PsycNet return pre-hydration DOM via `chrome.scripting.executeScript`, causing generic app-shell titles (e.g. "APA PsycNet FullTextHTML page") to leak through. Improved title-quality heuristics and a short retry/poll loop are planned. For now, users should correct the title field manually.

### Out-of-scope pages

PDF viewer pages and paywalled redirect pages are explicitly out of scope. No handling is planned.

### Firefox support

The extension is Chrome MV3 only. Firefox support is planned and will require a `browser_specific_settings.gecko` block in `manifest.json` plus any MV3 compatibility shims.
