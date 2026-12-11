/**
 * What Jaguar needs from Vela. Run it before any Vela upgrade: whatever a new
 * version drops or renames fails here, not on a trader's screen. Vela itself is
 * kept in vendor/vela, so nothing changes until we change it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as vela from "@luxalgo/vela";
import * as plugin from "@luxalgo/vela/plugin";
import { describe, expect, it } from "vitest";
import { VELA_INDICATORS } from "./vela-indicators";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const sources = (dir: string): string[] =>
  readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? sources(`${dir}/${f.name}`)
      : /\.tsx?$/.test(f.name)
        ? [`${dir}/${f.name}`]
        : [],
  );

describe("Vela can't change or vanish under us", () => {
  it("is installed from our own copy, in the version we tested", () => {
    const pkg = JSON.parse(read("package.json"));
    expect(pkg.dependencies["@luxalgo/vela"]).toMatch(/^file:vendor\/vela\/.+\.tgz$/);
    expect(pkg.overrides["@luxalgo/vela-ui"]).toMatch(/^file:vendor\/vela\/.+\.tgz$/);
    const installed = JSON.parse(read("node_modules/@luxalgo/vela/package.json")).version;
    expect(pkg.dependencies["@luxalgo/vela"]).toContain(`vela-${installed}.tgz`);
  });

  it("is used only inside features/charting", () => {
    const outside = sources("src").filter(
      (f) =>
        !f.startsWith("src/features/charting/") && /(from|import\()\s*["']@luxalgo\//.test(read(f)),
    );
    expect(outside).toEqual([]);
  });

  it("doesn't bring in the AGPL Pine Script packages", () => {
    expect(read("package-lock.json")).not.toMatch(/"node_modules\/(@luxalgo\/vela-pinets|pinets)"/);
  });
});

describe("what we use is there", () => {
  it("the calls", () => {
    for (const name of ["Vela", "createTheme"])
      expect(typeof (vela as Record<string, unknown>)[name], name).toBe("function");
    for (const name of ["registerRendererLayer", "registerNativeIndicator"])
      expect(typeof (plugin as Record<string, unknown>)[name], name).toBe("function");
  });

  it("every indicator in our menu", () => {
    // They register when a chart opens, which needs a browser: look in the package instead.
    const dist = "node_modules/@luxalgo/vela/dist";
    const code = readdirSync(join(process.cwd(), dist))
      .filter((f) => f.startsWith("chunk-") && f.endsWith(".js"))
      .map((f) => read(`${dist}/${f}`))
      .join("\n");
    const gone = VELA_INDICATORS.map((i) => i.type).filter((t) => !code.includes(`"${t}"`));
    expect(gone).toEqual([]);
  });

  it("every drawing tool in our menu", () => {
    const menu = read("src/features/trade/components/drawing-toolbar.tsx");
    const ours = read("src/features/charting/vela-drawings.ts");
    const map = ours.slice(ours.indexOf("VELA_TOOL:"), ours.indexOf("OUR_TOOL"));
    const wanted = [
      ...[...menu.matchAll(/"vela:(\w+)"/g)].map((m) => m[1]),
      ...[...map.matchAll(/: "(\w+)"/g)].map((m) => m[1]),
    ];
    expect(wanted.length).toBeGreaterThan(60);
    const there = new Set(vela.drawingTypes().map((d) => (typeof d === "string" ? d : d.type)));
    expect(wanted.filter((t) => !there.has(t))).toEqual([]);
  });
});
