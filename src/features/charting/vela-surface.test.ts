/**
 * What Vela's code is allowed to do, checked on every test run, so an
 * upgrade can't quietly add a way to run strings as code, talk to another
 * window, or call a new web address. See docs/VELA_AND_INJECTION_AUDIT.md.
 *
 * Scans the installed @luxalgo/vela and @luxalgo/vela-ui files that Jaguar
 * loads. Vela's bundled data providers (Binance, Coinbase, Hyperliquid) and
 * its all-in-one browser bundle are left out: Jaguar never imports them
 * (our prices come through jaguar-provider.ts).
 *
 * If this fails after an upgrade, read what changed before allowing it.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const PACKAGES = ["node_modules/@luxalgo/vela/dist", "node_modules/@luxalgo/vela-ui/dist"];
/** Files Jaguar never loads (see above). */
const NOT_LOADED = /(^|[\\/])providers[\\/]|vela\.global(\.min)?\.js$/;

/** Ways to run text as code, reach another window, or use the network. */
const FORBIDDEN: [string, RegExp][] = [
  ["eval", /\beval\s*\(/],
  ["new Function", /\bnew Function\s*\(/],
  ["postMessage", /\.postMessage\s*\(/],
  ["document.write", /\bdocument\.write\s*\(/],
  ["fetch", /\bfetch\s*\(/],
  ["WebSocket", /\bnew WebSocket\s*\(/],
  ["XMLHttpRequest", /\bXMLHttpRequest\b/],
  ["sendBeacon", /\bsendBeacon\s*\(/],
];

/**
 * Web addresses Vela's loaded code mentions today, and why each is harmless:
 * the SVG namespace (not a request), Vela's own site in its credit link, and
 * coin icons used only by the bundled providers we don't register.
 */
const KNOWN_HOSTS = ["www.w3.org", "velacharts.dev", "crypto-icons.ledger.com"];

function jsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsFiles(path);
    return /\.(c|m)?js$/.test(name) && !NOT_LOADED.test(path) ? [path] : [];
  });
}

const files = PACKAGES.flatMap(jsFiles);

describe("Vela's code surface", () => {
  it("finds the files to check", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it("has no eval, network calls or cross-window messages in what Jaguar loads", () => {
    const found = files.flatMap((f) => {
      const code = readFileSync(f, "utf8");
      return FORBIDDEN.filter(([, re]) => re.test(code)).map(([name]) => `${name} in ${f}`);
    });
    expect(found).toEqual([]);
  });

  it("mentions no web address beyond the known ones", () => {
    const hosts = new Set(
      files.flatMap((f) =>
        [...readFileSync(f, "utf8").matchAll(/https?:\/\/([a-zA-Z0-9.-]+)/g)].map((m) => m[1]),
      ),
    );
    expect([...hosts].filter((h) => !KNOWN_HOSTS.includes(h))).toEqual([]);
  });
});
