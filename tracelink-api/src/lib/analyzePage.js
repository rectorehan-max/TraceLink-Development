const crypto = require("crypto");
const cheerio = require("cheerio");

const MIN_TEXT_LENGTH = 100; // below this the page counts as "insufficient content"
const EXCERPT_LENGTH = 2000; // characters of visible text stored per page
const MAX_HEADINGS_PER_LEVEL = 20;

// Collapses whitespace and optionally cuts the text to `max` characters.
function clean(text, max) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  return max ? t.slice(0, max) : t;
}

// Reads the structure of an HTML page. Pure extraction: no AI, no network.
// Returns the fields stored in PAGE_ANALYSIS.
function analyzeHtml(html) {
  const $ = cheerio.load(html);

  const title = clean($("title").first().text(), 500) || null;

  let metaDescription = null;
  $("meta").each((_, el) => {
    if (($(el).attr("name") || "").toLowerCase() === "description") {
      metaDescription = clean($(el).attr("content"), 1000) || null;
      return false; // stop at the first description tag
    }
  });

  const headings = { counts: {} };
  for (let level = 1; level <= 6; level++) {
    const tag = `h${level}`;
    const found = $(tag);
    headings.counts[tag] = found.length;
    if (found.length > 0) {
      headings[tag] = found
        .slice(0, MAX_HEADINGS_PER_LEVEL)
        .map((_, el) => clean($(el).text(), 200))
        .get()
        .filter(Boolean);
    }
  }

  const linkCount = $("a[href]").length;
  const formCount = $("form").length;

  // Visible text: drop everything that is not readable page content first.
  $("script, style, noscript, template, svg, iframe, head").remove();
  // Join text pieces with a space so words from neighbouring elements do not run together.
  const pieces = [];
  (function collect(nodes) {
    for (const node of nodes) {
      if (node.type === "text") pieces.push(node.data);
      else if (node.children) collect(node.children);
    }
  })($("body").length ? $("body")[0].children : $.root()[0].children);
  const text = clean(pieces.join(" "));

  const analysisStatus = text.length < MIN_TEXT_LENGTH ? "INSUFFICIENT_CONTENT" : "COMPLETED";

  return {
    analysisStatus,
    title,
    metaDescription,
    headings,
    linkCount,
    formCount,
    textExcerpt: text.slice(0, EXCERPT_LENGTH) || null,
    // Fingerprint of the whole visible text, so a later scan can tell if the content changed.
    contentFingerprint: crypto.createHash("sha256").update(text).digest("hex"),
  };
}

module.exports = { analyzeHtml };
