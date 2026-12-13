import { describe, expect, it } from "vitest";
import {
  LIST_WIDTH_DEFAULT,
  LIST_WIDTH_MAX,
  LIST_WIDTH_MIN,
  dragListWidth,
  readListWidth,
} from "./list-width";

describe("notes list width", () => {
  it("reads back only a usable width", () => {
    expect(readListWidth(320)).toBe(320);
    expect(readListWidth(9999)).toBe(LIST_WIDTH_MAX);
    expect(readListWidth(10)).toBe(LIST_WIDTH_MIN);
    expect(readListWidth("wide")).toBe(LIST_WIDTH_DEFAULT);
    expect(readListWidth(NaN)).toBe(LIST_WIDTH_DEFAULT);
  });

  it("drags wider and narrower within the limits", () => {
    expect(dragListWidth(260, 100)).toEqual({ width: 360, fold: false });
    expect(dragListWidth(260, 1000)).toEqual({ width: LIST_WIDTH_MAX, fold: false });
    expect(dragListWidth(260, -80)).toEqual({ width: LIST_WIDTH_MIN, fold: false });
  });

  it("folds away when dragged very narrow, keeping the width for next time", () => {
    expect(dragListWidth(260, -200)).toEqual({ width: 260, fold: true });
  });
});
