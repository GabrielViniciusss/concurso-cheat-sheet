// A small robots.txt reader (RFC 9309): groups by user-agent, Allow/Disallow with `*` and `$`, the longest matching
// rule wins and Allow wins a tie. The group for our product token is used; without one, the `*` group; without
// either, everything is allowed.

export type RobotsRule = { allow: boolean; pattern: string };
export type RobotsGroup = { agents: string[]; rules: RobotsRule[] };

/** RFC 9309 asks crawlers to parse at least 500 KiB; more than that is cut. */
export const ROBOTS_MAX_BYTES = 512 * 1024;

export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      // Consecutive user-agent lines share one group; a user-agent after rules starts a new one.
      if (!current || current.rules.length) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if ((key === "allow" || key === "disallow") && current) {
      if (value) current.rules.push({ allow: key === "allow", pattern: normalizePath(value) });
    }
  }
  return groups;
}

/** Percent escapes in upper case and non-ASCII characters encoded, so pattern and path compare alike. */
function normalizePath(value: string) {
  return value
    .replace(/%[0-9a-f]{2}/gi, (m) => m.toUpperCase())
    .replace(/[^\x00-\x7f]/g, (c) => encodeURIComponent(c));
}

function agentToken(agent: string) {
  return agent.split("/")[0].trim();
}

export function rulesFor(groups: RobotsGroup[], productToken: string): RobotsRule[] {
  const token = productToken.toLowerCase();
  const own = groups.filter((g) => g.agents.some((a) => agentToken(a) === token));
  if (own.length) return own.flatMap((g) => g.rules);
  return groups.filter((g) => g.agents.includes("*")).flatMap((g) => g.rules);
}

export function patternMatches(pattern: string, path: string) {
  const anchored = pattern.endsWith("$");
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const source = body
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}${anchored ? "$" : ""}`).test(path);
}

/** Whether `pathAndQuery` (as in a URL: "/dir/file.pdf?x=1") may be fetched by `productToken`. */
export function robotsAllows(text: string, productToken: string, pathAndQuery: string) {
  const path = normalizePath(pathAndQuery || "/");
  if (path === "/robots.txt") return true;
  let best: RobotsRule | null = null;
  for (const rule of rulesFor(parseRobots(text), productToken)) {
    if (!patternMatches(rule.pattern, path)) continue;
    if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow)) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}
