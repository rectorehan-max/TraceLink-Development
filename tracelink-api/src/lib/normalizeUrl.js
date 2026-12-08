// Validates and normalizes a raw URL string. Returns { normalized } on
// success or { reason } when the value is not a usable http(s) URL.
function normalizeUrl(raw) {
  let candidate = raw.trim();

  // Spreadsheets often hold bare domains like "example.com/page".
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    if (/^[^\s/]+\.[^\s/]+/.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return { reason: "Not a valid URL" };
    }
  }

  try {
    const u = new URL(candidate);
    if (u.protocol !== "http:" && u.protocol !== "https:") {
      return { reason: "Only http and https URLs are supported" };
    }
    u.hash = "";
    let normalized = u.toString(); // host is already lowercased by URL
    if (u.pathname === "/" && normalized.endsWith("/") && !u.search) normalized = normalized.slice(0, -1);
    return { normalized };
  } catch {
    return { reason: "Not a valid URL" };
  }
}

module.exports = { normalizeUrl };
