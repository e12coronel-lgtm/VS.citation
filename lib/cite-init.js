// citation.min.js is a Browserify bundle that exposes a global require().
// The "citation-js" string key is the full entry point: it loads all plugins
// (plugin-csl, plugin-bibtex, etc.) and exports Cite directly.
(function () {
  try {
    window.Cite = require('citation-js');
  } catch (e) {
    console.error('Togurt EasyCite: could not initialize Citation.js --', e.message);
  }
})();
