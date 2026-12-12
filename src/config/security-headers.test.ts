import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

const SB = "https://abcdefgh.supabase.co";
const directive = (csp: string, name: string) =>
  csp
    .split("; ")
    .find((d) => d.startsWith(`${name} `))
    ?.split(" ")
    .slice(1) ?? [];

describe("content security policy", () => {
  const csp = contentSecurityPolicy({ supabaseUrl: SB });
  it("lets the app reach only Supabase and the market data it uses", () => {
    expect(directive(csp, "connect-src")).toEqual([
      "'self'",
      SB,
      "wss://abcdefgh.supabase.co",
      "https://data-api.binance.vision",
      "wss://data-stream.binance.vision",
      "wss://ws.kraken.com",
    ]);
  });
  it("blocks outside scripts, plugins, framing and posting elsewhere", () => {
    expect(directive(csp, "script-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(directive(csp, "object-src")).toEqual(["'none'"]);
    expect(directive(csp, "frame-ancestors")).toEqual(["'none'"]);
    expect(directive(csp, "form-action")).toEqual(["'self'"]);
    expect(directive(csp, "base-uri")).toEqual(["'self'"]);
  });
  it("no eval in production; development gets what Next needs", () => {
    expect(csp).not.toContain("unsafe-eval");
    const dev = contentSecurityPolicy({ supabaseUrl: SB, dev: true });
    expect(directive(dev, "script-src")).toContain("'unsafe-eval'");
    expect(dev).not.toContain("upgrade-insecure-requests");
  });
  it("a missing or odd Supabase address adds nothing", () => {
    for (const bad of [undefined, "", "not a url", "http://plain.example"])
      expect(directive(contentSecurityPolicy({ supabaseUrl: bad }), "connect-src")).not.toContain(
        bad ?? "",
      );
  });
});

describe("security headers", () => {
  it("sends each protection once", () => {
    const keys = securityHeaders({ supabaseUrl: SB }).map((h) => h.key);
    expect(keys).toEqual([
      "Content-Security-Policy",
      "X-Frame-Options",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Strict-Transport-Security",
      "Permissions-Policy",
    ]);
  });
});
