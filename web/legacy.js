"use strict";
// Preserve recognized bookmarks into the old search page on the collection's new base URL.
(() => {
  const searchAnchors = new Set([
    "form", "line", "random", "input-note", "error", "solver-name", "progress", "cells",
    "instruction", "timeline", "prev", "play", "next", "start", "comparison", "methods", "insight"
  ]);
  function moveSearchBookmark() {
    if (!searchAnchors.has(location.hash.slice(1))) return;
    const search = new URL("./search/", location.href);
    search.search = location.search;
    search.hash = location.hash;
    location.replace(search);
  }
  window.addEventListener("hashchange", moveSearchBookmark);
  moveSearchBookmark();
})();
