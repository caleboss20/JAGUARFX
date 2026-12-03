import { describe, expect, it } from "vitest";
import { bodyHtml, htmlToText, plainToHtml } from "./note-format";

describe("note format", () => {
  it("turns template text into editor HTML", () => {
    const html = plainToHtml("## Plan\n- one\n[ ] check\n[x] done\nplain <b>");
    expect(html).toContain("<h2>Plan</h2>");
    expect(html).toContain("<ul><li><p>one</p></li></ul>");
    expect(html).toContain('data-type="taskItem" data-checked="false"><p>check</p>');
    expect(html).toContain('data-checked="true"');
    expect(html).toContain("<p>plain &lt;b&gt;</p>");
  });
  it("leaves HTML notes alone", () => {
    expect(bodyHtml("<p>hi</p>")).toBe("<p>hi</p>");
  });
  it("gets plain words back for search and .txt", () => {
    const text = htmlToText(
      '<h2>Plan</h2><ul><li><p>one</p></li></ul><p>a &amp; b</p><img src="x">',
    );
    expect(text).toContain("Plan");
    expect(text).toContain("- one");
    expect(text).toContain("a & b");
    expect(text).toContain("[picture]");
  });
});
