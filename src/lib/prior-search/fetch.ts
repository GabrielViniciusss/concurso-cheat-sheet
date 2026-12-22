import "server-only";

import dns from "node:dns";
import https from "node:https";
import type { IncomingMessage } from "node:http";
import type { LookupFunction } from "node:net";
import { siteConfig } from "@/config/site";
import { ImportError } from "./errors";
import { checkTargetUrl, isPublicAddress } from "./net";
import { isHtmlType, MAX_PDF_BYTES, pdfFileName, readPdfCapped } from "./pdf";
import { robotsAllows, ROBOTS_MAX_BYTES } from "./robots";

// Downloads a public PDF of a prior exam for the person who asked (spec §4.5, step 2): https only, public addresses
// only (checked when connecting, so a DNS answer cannot switch to a private one after the check), the site's
// robots.txt respected for our user agent, at most 5 redirects, no cookies or login, 50 MB and 60 s at most.

export const ROBOTS_TOKEN = siteConfig.name.replace(/[^A-Za-z0-9]/g, "");
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/[^\x21-\x7e]/g, "");
export const USER_AGENT = `${ROBOTS_TOKEN}/1.0 (prior exam PDFs fetched on a user's request${siteUrl ? `; +${siteUrl}` : ""})`;

export const MAX_REDIRECTS = 5;
export const DOWNLOAD_TIMEOUT_MS = 60_000;
const ROBOTS_TIMEOUT_MS = 15_000;

class PrivateAddressError extends Error {
  code = "EPRIVATE";
}

/** Resolves like dns.lookup, but refuses a host if any of its addresses is not public. */
const guardedLookup = ((hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
  dns.lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || addresses.some((a) => !isPublicAddress(a.address))) {
      return callback(new PrivateAddressError(`${hostname} resolves to a non-public address`));
    }
    if (options?.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}) as unknown as LookupFunction;

function request(url: URL, accept: string, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: "GET",
        agent: false,
        lookup: guardedLookup,
        signal,
        headers: { "user-agent": USER_AGENT, accept, "accept-encoding": "identity" },
      },
      resolve,
    );
    req.on("error", reject);
    req.end();
  });
}

function toImportError(error: unknown, signal: AbortSignal): ImportError {
  if (error instanceof ImportError) return error;
  if (error instanceof PrivateAddressError) return new ImportError("private");
  if (signal.aborted) return new ImportError("timeout");
  return new ImportError("network", error instanceof Error ? error.message : undefined);
}

const REDIRECT = new Set([301, 302, 303, 307, 308]);

/** GET with redirects followed by hand, each hop checked (and passed to `beforeEach`, for robots.txt). */
async function follow(start: URL, accept: string, signal: AbortSignal, beforeEach?: (url: URL) => Promise<void>) {
  let url = start;
  for (let hop = 0; ; hop++) {
    url = checkTargetUrl(url);
    await beforeEach?.(url);
    const res = await request(url, accept, signal);
    const location = res.headers.location;
    if (res.statusCode && REDIRECT.has(res.statusCode) && location) {
      res.resume();
      if (hop >= MAX_REDIRECTS) throw new ImportError("redirects");
      try {
        url = new URL(location, url);
      } catch {
        throw new ImportError("bad_url");
      }
      continue;
    }
    return { res, url };
  }
}

async function readText(res: IncomingMessage, max: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of res as AsyncIterable<Buffer>) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= max) {
      res.destroy();
      break;
    }
  }
  return Buffer.concat(chunks).subarray(0, max).toString("utf8");
}

/**
 * The robots.txt of an origin: its text, "" when it does not exist (4xx: everything allowed, RFC 9309), or an
 * error when the server fails or does not answer (5xx, timeout: we do not download, as the RFC asks).
 */
async function fetchRobots(origin: string, signal: AbortSignal): Promise<string> {
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(ROBOTS_TIMEOUT_MS)]);
  try {
    const { res } = await follow(new URL("/robots.txt", origin), "text/plain", timeout);
    const status = res.statusCode ?? 0;
    if (status >= 200 && status < 300) return await readText(res, ROBOTS_MAX_BYTES);
    res.resume();
    if (status >= 400 && status < 500) return "";
    throw new ImportError("robots_unavailable");
  } catch {
    // 5xx, no answer, or a redirect we would not follow: as good as no answer.
    if (signal.aborted) throw new ImportError("timeout");
    throw new ImportError("robots_unavailable");
  }
}

export type DownloadedPdf = { bytes: Uint8Array; finalUrl: string; fileName: string };

/** Downloads one public PDF following the rules above, or throws an ImportError saying why not. */
export async function fetchPublicPdf(rawUrl: string, options: { timeoutMs?: number } = {}): Promise<DownloadedPdf> {
  const signal = AbortSignal.timeout(options.timeoutMs ?? DOWNLOAD_TIMEOUT_MS);
  const robots = new Map<string, Promise<string>>();
  const checkRobots = async (url: URL) => {
    if (!robots.has(url.origin)) robots.set(url.origin, fetchRobots(url.origin, signal));
    const text = await robots.get(url.origin)!;
    if (!robotsAllows(text, ROBOTS_TOKEN, `${url.pathname}${url.search}`)) throw new ImportError("robots");
  };

  let res: IncomingMessage | undefined;
  try {
    const start = checkTargetUrl(rawUrl);
    const followed = await follow(start, "application/pdf", signal, checkRobots);
    res = followed.res;
    const status = res.statusCode ?? 0;
    if (status === 401 || status === 403 || status === 407 || status === 429) throw new ImportError("blocked");
    if (status === 404 || status === 410) throw new ImportError("not_found");
    if (status < 200 || status >= 300) throw new ImportError("http", String(status));
    if (isHtmlType(res.headers["content-type"])) throw new ImportError("not_pdf");
    const length = Number(res.headers["content-length"] ?? "");
    if (Number.isFinite(length) && length > MAX_PDF_BYTES) throw new ImportError("too_large");
    const response = res;
    const bytes = await readPdfCapped(response as AsyncIterable<Uint8Array>, MAX_PDF_BYTES, () => response.destroy());
    return { bytes, finalUrl: followed.url.toString(), fileName: pdfFileName(followed.url, res.headers["content-disposition"]) };
  } catch (error) {
    res?.destroy();
    throw toImportError(error, signal);
  }
}
