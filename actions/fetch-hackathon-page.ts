import { lookup } from "node:dns/promises";
import { defineAction, fail } from "@agent-native/core/action";
import { z } from "zod";

const USER_AGENT =
  "Mozilla/5.0 (compatible; Podium/1.0; +https://www.builder.io/hackathon)";

// Cap the fetched page before parsing: a very large or binary page is never
// buffered whole. The cleaned text is capped separately at 60,000 chars.
const MAX_FETCH_BYTES = 2_000_000;
const MAX_REDIRECTS = 5;

/**
 * Reject a URL that does not point at a public web page. Only http/https
 * are allowed, and the host must not be localhost, a private or link-local
 * IP, or a hostname that resolves to one. Without this, an authenticated
 * user could make the server fetch internal addresses (SSRF).
 */
function isPrivateIPv4(parts: number[]): boolean {
  const a = parts[0] ?? 0;
  const b = parts[1] ?? 0;
  const c = parts[2] ?? 0;
  if (a === 10) return true;
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 0) return true;
  if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIP(address: string): boolean {
  // IPv4-mapped IPv6 (::ffff:a.b.c.d): check the embedded IPv4.
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped?.[1]) {
    return isPrivateIPv4(mapped[1].split(".").map(Number));
  }
  if (address.includes(".")) {
    const parts = address.split(".").map(Number);
    if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
      return isPrivateIPv4(parts);
    }
    return true;
  }
  const lower = address.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  return false;
}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    fail(`Not a valid URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    fail(`Only http and https URLs can be fetched: ${raw}`);
  }
  const host = url.hostname;
  if (!host || host === "localhost" || host.endsWith(".localhost")) {
    fail(`Refusing to fetch a non-public host: ${host}`);
  }
  if (isPrivateIP(host)) {
    fail(`Refusing to fetch a non-public host: ${host}`);
  }
  // A hostname can resolve to a private address (DNS rebinding), so check
  // the resolved addresses too, not just the literal host.
  try {
    const addresses = await lookup(host, { all: true });
    for (const { address } of addresses) {
      if (isPrivateIP(address)) {
        fail(`Refusing to fetch a host that resolves to a private address: ${host}`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Refusing")) throw err;
    fail(`Could not resolve ${host}: ${err instanceof Error ? err.message : "DNS error"}`);
  }
  return url;
}

async function readCappedText(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.length;
      if (total > MAX_FETCH_BYTES) {
        await reader.cancel();
        fail(`Page is too large to fetch (over ${MAX_FETCH_BYTES} bytes)`);
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(merged);
}

function decodeEntities(value: string): string {
  const fromCodePoint = (code: number): string => {
    try {
      return String.fromCodePoint(code);
    } catch {
      return "�";
    }
  };
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_m, code: string) =>
      fromCodePoint(Number(code)),
    )
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, code: string) =>
      fromCodePoint(Number.parseInt(code, 16)),
    );
}

function cleanHtml(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1] ? decodeEntities(titleMatch[1].trim()) : "";
  const text = decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60000);
  return { title, text };
}

async function fetchPage(
  url: string,
): Promise<{ title: string; text: string; html: string }> {
  let current = await assertPublicUrl(url);
  let res: Response | null = null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      res = await fetch(current, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
        signal: AbortSignal.timeout(15000),
        // Redirects are followed manually so each target is checked too.
        redirect: "manual",
      });
    } catch (err) {
      fail(`Failed to fetch ${current}: ${err instanceof Error ? err.message : "network error"}`);
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) fail(`Failed to fetch ${current}: HTTP ${res.status}`);
      if (hop === MAX_REDIRECTS) fail(`Too many redirects fetching ${url}`);
      current = await assertPublicUrl(new URL(location, current).toString());
      continue;
    }
    break;
  }
  if (!res) fail(`Failed to fetch ${url}`);
  if (!res.ok) {
    fail(`Failed to fetch ${current}: HTTP ${res.status}`);
  }
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType && !/text\/html|application\/xhtml\+xml/i.test(contentType)) {
    fail(`Refusing to parse non-HTML content (${contentType}) from ${current}`);
  }
  const html = await readCappedText(res);
  const { title, text } = cleanHtml(html);
  return { title, text, html };
}

const RULES_LINK = /rules|guidelines|terms|official-rules/i;

function findRulesUrl(html: string, base: string): string | null {
  const baseUrl = new URL(base);
  const anchor = /<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = anchor.exec(html)) !== null) {
    const href = match[1];
    if (!href) continue;
    const linkText = (match[2] ?? "").replace(/<[^>]+>/g, " ");
    if (!RULES_LINK.test(href) && !RULES_LINK.test(linkText)) continue;
    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.origin === baseUrl.origin) return resolved.toString();
    } catch {
      continue;
    }
  }
  return null;
}

export default defineAction({
  description:
    "Fetch a hackathon page (and any linked rules page) and return cleaned text. No interpretation or extraction.",
  schema: z.object({
    url: z.string().url().describe("URL of the hackathon page to fetch"),
  }),
  outputSchema: z.object({
    url: z.string().describe("URL that was fetched"),
    title: z.string().describe("Page <title> text, or an empty string"),
    text: z.string().describe("Cleaned visible page text, capped at 60000 characters"),
    rulesText: z.string().describe("Cleaned text of the linked rules page, or an empty string when none was found"),
    rulesFetchFailed: z.boolean().describe("True when a rules page was found but could not be fetched"),
    fetchedAt: z.string().describe("ISO timestamp of the fetch"),
  }),
  http: { method: "GET" },
  readOnly: true,
  run: async ({ url }) => {
    const { title, text, html } = await fetchPage(url);
    // The rules link lives in the raw markup (cleanHtml strips anchors), so
    // scan the same fetched HTML instead of fetching the page twice.
    let rulesText = "";
    let rulesFetchFailed = false;
    const rulesUrl = findRulesUrl(html, url);
    if (rulesUrl) {
      try {
        const rules = await fetchPage(rulesUrl);
        rulesText = rules.text;
      } catch {
        rulesFetchFailed = true;
      }
    }
    return { url, title, text, rulesText, rulesFetchFailed, fetchedAt: new Date().toISOString() };
  },
});
