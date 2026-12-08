// Created date: 20261207
// SRS v0.3 S10 (recommended): the worker fetches addresses that users upload,
// so it refuses private, loopback, link-local and cloud-metadata addresses.
// Checked before the first request and again for every redirect hop.
// Local testing against a site on this machine: set ALLOW_PRIVATE_URLS=true.
// Limit: the address is resolved here and again by fetch, so a hostile DNS
// server could still answer differently the second time (DNS rebinding).
const dns = require("node:dns").promises;
const net = require("node:net");

function ipv4Private(ip) {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 ||          // this network, private, loopback
    (a === 100 && b >= 64 && b <= 127) ||               // carrier-grade NAT
    (a === 169 && b === 254) ||                         // link-local and cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||                           // IETF protocol assignments
    (a === 198 && (b === 18 || b === 19)) ||            // benchmarking
    a >= 224;                                           // multicast and reserved
}

function isPrivateAddress(address) {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (net.isIPv4(ip)) return ipv4Private(ip);
  if (!net.isIPv6(ip)) return true; // unparseable: refuse
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return ipv4Private(mapped[1]);
  // URL parsing rewrites ::ffff:127.0.0.1 as ::ffff:7f00:1, so read that form too.
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip);
  if (mappedHex) {
    const high = parseInt(mappedHex[1], 16);
    const low = parseInt(mappedHex[2], 16);
    return ipv4Private(`${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`);
  }
  return ip === "::" || ip === "::1" ||
    /^f[cd]/.test(ip) ||         // unique local fc00::/7
    /^fe[89ab]/.test(ip) ||      // link-local fe80::/10
    /^ff/.test(ip);              // multicast
}

// Returns null when the URL may be fetched, otherwise the reason it may not.
async function blockedReason(urlString) {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    return "The address is not a valid URL";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "Only http and https addresses are checked";
  if (url.username || url.password) return "URL credentials are not permitted";
  if (["test", "development"].includes(process.env.NODE_ENV) && process.env.ALLOW_PRIVATE_URLS === "true") return null;
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return "The address points to this server";
  const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((entry) => entry.address);
  if (!addresses.length || addresses.some(isPrivateAddress)) {
    return "The address is private or local, so TraceLink does not request it";
  }
  return null;
}

module.exports = { blockedReason, isPrivateAddress };
