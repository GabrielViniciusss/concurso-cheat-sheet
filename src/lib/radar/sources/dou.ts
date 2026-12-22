import "server-only";
import { unzipSync } from "fflate";
import { todayIn } from "@/lib/dates";
import { douItemFromArticle, parseDouArticle } from "../dou-xml";
import type { RadarItemInput } from "../item";
import { BRASILIA, type RadarSource } from "../source";

// Diário Oficial da União through INlabs (Imprensa Nacional open data, free account: docs/setup/inlabs.md).
// Protocol from the official example, Imprensa-Nacional/inlabs public/python/inlabs-auto-download-xml.py: POST
// logar.php (form email/password) → cookie inlabs_session_cookie → GET index.php?p=<date>&dl=<date>-<SECTION>.zip
// with that cookie and the header origem: 736372697074. 404 = edition not published. Files are out from 10:00
// (Brasília); INlabs keeps the last 4 months. Concurso openings come out in section 3 (DO3, and the extra DO3E):
// sections 1 and 2 carry authorizations, appointments and results (HugoCBB/bot-concurso; buscadordeeditais reads
// only DO3/DO3E). Not yet run against the real service: the account did not exist when this was written.

const BASE = "https://inlabs.in.gov.br";
const ORIGIN_HEADER = "736372697074";
const SECTIONS = ["DO3", "DO3E"] as const;
const MAX_ZIP_BYTES = 150 * 1024 * 1024;
const MAX_ACT_BYTES = 200 * 1024;

export function douEnabled() {
  return Boolean(process.env.INLABS_EMAIL?.trim() && process.env.INLABS_PASSWORD);
}

function sessionCookie(response: Response): string | null {
  for (const header of response.headers.getSetCookie()) {
    const value = /^\s*inlabs_session_cookie=([^;]*)/.exec(header)?.[1];
    if (value) return value;
  }
  return null;
}

async function login(): Promise<string> {
  let response = await fetch(`${BASE}/logar.php`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ email: process.env.INLABS_EMAIL!.trim(), password: process.env.INLABS_PASSWORD! }),
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  // The cookie may come on the first answer or on a redirect after it.
  for (let hops = 0; hops < 3; hops++) {
    const cookie = sessionCookie(response);
    if (cookie) return cookie;
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) break;
    response = await fetch(new URL(location, BASE), { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  }
  throw new Error(`INlabs: login refused (HTTP ${response.status}). Check INLABS_EMAIL and INLABS_PASSWORD.`);
}

async function download(date: string, section: string, cookie: string): Promise<Uint8Array | null> {
  const response = await fetch(`${BASE}/index.php?p=${date}&dl=${date}-${section}.zip`, {
    headers: { cookie: `inlabs_session_cookie=${cookie}`, origem: ORIGIN_HEADER },
    signal: AbortSignal.timeout(120_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`INlabs ${section} ${date}: HTTP ${response.status}`);
  if (Number(response.headers.get("content-length") ?? 0) > MAX_ZIP_BYTES) throw new Error(`INlabs ${section} ${date}: ZIP too large`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Anything but a ZIP ("PK") is read as "not published" (the service's answer for a missing file is unverified).
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    console.warn(`INlabs ${section} ${date}: answer is not a ZIP (${bytes.length} bytes)`);
    return null;
  }
  return bytes;
}

const decoder = new TextDecoder("utf-8");

/** Concurso openings among the acts of one day's ZIP. Acts over 200 KB are skipped (tables, long annexes). */
export function douItemsFromZip(zip: Uint8Array): RadarItemInput[] {
  const files = unzipSync(zip, { filter: (file) => file.name.toLowerCase().endsWith(".xml") && file.originalSize <= MAX_ACT_BYTES });
  const items: RadarItemInput[] = [];
  for (const name of Object.keys(files)) {
    const xml = decoder.decode(files[name]);
    delete files[name];
    if (!/concurso/i.test(xml)) continue;
    const article = parseDouArticle(xml);
    const item = article ? douItemFromArticle(article) : null;
    if (item) items.push(item);
  }
  return items;
}

export const douSource: RadarSource = {
  id: "dou",
  enabled: douEnabled,
  async fetch(now) {
    const date = todayIn(BRASILIA, now);
    const cookie = await login();
    const items: RadarItemInput[] = [];
    for (const section of SECTIONS) {
      const zip = await download(date, section, cookie);
      if (zip) items.push(...douItemsFromZip(zip));
    }
    return items;
  },
};
