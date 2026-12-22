import { isIP } from "node:net";
import { ImportError } from "./errors";

// SSRF guard for the server-side download: only https on the default port, and only addresses on the public
// internet. Every address a host resolves to is checked at connect time (see fetch.ts), not just here.

function parseIpv4(address: string): number[] | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  const octets = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return octets.every((o) => Number.isInteger(o) && o >= 0 && o <= 255) ? octets : null;
}

function isPublicIpv4([a, b, c]: number[]) {
  if (a === 0 || a === 10 || a === 127) return false; // "this" network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local (cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return false; // private
  if (a === 192 && b === 168) return false; // private
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // IETF protocol assignments, TEST-NET-1
  if (a === 192 && b === 88 && c === 99) return false; // 6to4 relay
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
  if (a >= 224) return false; // multicast, reserved, broadcast
  return true;
}

/** The 8 groups of an IPv6 address, or null. Accepts "::", a zone ("%eth0") and a trailing IPv4. */
function parseIpv6(input: string): number[] | null {
  let address = input.replace(/%.*$/, "").toLowerCase();
  const tail = address.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (tail) {
    const v4 = parseIpv4(tail[2]);
    if (!v4) return null;
    address = `${tail[1]}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  if (groups.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map((g) => parseInt(g, 16));
}

function isPublicIpv6(g: number[]) {
  // IPv4-mapped (::ffff:a.b.c.d) and IPv4-compatible (::a.b.c.d): judge the IPv4 inside.
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    if (g[5] === 0 && g[6] === 0) return false; // ::, ::1 and the like
    return isPublicIpv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff]);
  }
  if ((g[0] & 0xe000) !== 0x2000) return false; // only global unicast (2000::/3)
  if (g[0] === 0x2001 && g[1] < 0x0200) return false; // IETF protocol assignments, Teredo
  if (g[0] === 0x2001 && g[1] === 0x0db8) return false; // documentation
  if (g[0] === 0x2002) return false; // 6to4 (carries an IPv4 we would not check)
  return true;
}

/** True only for an address on the public internet. Anything unparseable counts as private. */
export function isPublicAddress(address: string) {
  const kind = isIP(address.replace(/%.*$/, ""));
  if (kind === 4) {
    const v4 = parseIpv4(address);
    return v4 ? isPublicIpv4(v4) : false;
  }
  if (kind === 6) {
    const v6 = parseIpv6(address);
    return v6 ? isPublicIpv6(v6) : false;
  }
  return false;
}

/** The URL if it may be requested at all: https, default port, no credentials, no private IP literal. */
export function checkTargetUrl(raw: string | URL): URL {
  let url: URL;
  try {
    url = typeof raw === "string" ? new URL(raw.trim()) : raw;
  } catch {
    throw new ImportError("bad_url");
  }
  if (url.protocol !== "https:") throw new ImportError(url.protocol === "http:" ? "not_https" : "bad_url");
  if (url.username || url.password) throw new ImportError("bad_url");
  if (url.port !== "") throw new ImportError("port");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host) throw new ImportError("bad_url");
  if (isIP(host)) {
    if (!isPublicAddress(host)) throw new ImportError("private");
  } else if (host === "localhost" || /\.(localhost|local|internal|home\.arpa)$/i.test(host) || !host.includes(".")) {
    throw new ImportError("private");
  }
  return url;
}
