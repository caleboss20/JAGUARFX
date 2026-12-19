import { describe, expect, it } from "vitest";
import { NO_RULES, readRulesForm } from "../../shared/rules/rules-form";
import {
  DRAFTS_SIZE,
  draftName,
  draftsOf,
  readDrafts,
  withDraft,
  withoutDraft,
  type DraftForm,
  type TaskDraft,
} from "../task-drafts";

const form: DraftForm = {
  onChart: false,
  chart: null,
  title: "Two careful Bitcoin trades",
  symbol: "BTCUSDT",
  trades: "2",
  rules: {
    ...NO_RULES,
    risk: { on: true, value: "1" },
    stop: true,
    strict: ["noStop"],
    countBroken: true,
  },
  questions: ["Why this trade?"],
  firstDay: "2026-12-21",
  due: "2026-12-26",
  weeks: 1,
};
const draft = (id: string, savedAt: number, classId = "c1"): TaskDraft => ({
  id,
  classId,
  savedAt,
  form,
});

describe("draft assignments", () => {
  it("read back exactly as saved, newest first", () => {
    const raw = JSON.stringify([draft("old", 1), draft("new", 2)]);
    expect(readDrafts(raw).map((d) => d.id)).toEqual(["new", "old"]);
    expect(readDrafts(raw)[0].form).toEqual(form);
  });

  it("keep a half finished one: empty boxes stay empty", () => {
    const half = { ...form, title: "", trades: "", due: "", questions: [] };
    expect(readDrafts(JSON.stringify([{ ...draft("a", 1), form: half }]))[0].form).toEqual(half);
    expect(draftName({ ...draft("a", 1), form: half })).toBe("Untitled assignment");
  });

  it("turn a damaged save into nothing, never a crash", () => {
    for (const raw of ["", "junk", "null", "{}", '[1,null,"x"]', '[{"id":5}]'])
      expect(readDrafts(raw)).toEqual([]);
  });

  it("keep the good drafts when one beside them is damaged", () => {
    const raw = JSON.stringify([draft("good", 1), { id: "bad", classId: "c1", form: 7 }]);
    expect(readDrafts(raw).map((d) => d.id)).toEqual(["good"]);
  });

  it("switch off odd rules instead of guessing them", () => {
    const r = readRulesForm({
      risk: { on: "yes", value: 9 },
      orderTypes: ["limit", "fast"],
      side: "up",
      strict: ["noStop", "everything"],
      hours: { on: true, sessions: ["london", "moon"], from: "8am", to: "17:00" },
    });
    expect(r.risk).toEqual({ on: false, value: "" });
    expect(r.side).toBeNull();
    expect(r.orderTypes).toEqual(["limit"]);
    expect(r.strict).toEqual(["noStop"]);
    expect(r.hours.sessions).toEqual(["london"]);
    expect(r.hours.to).toBe("17:00");
  });

  it("drop a damaged past chart, keep the rest of the draft", () => {
    const raw = JSON.stringify([
      { ...draft("a", 1), form: { ...form, onChart: true, chart: { candles: "x" } } },
    ]);
    const [d] = readDrafts(raw);
    expect(d.form.onChart).toBe(true);
    expect(d.form.chart).toBeNull();
    expect(d.form.title).toBe(form.title);
  });

  it("replace a draft saved again, and remove one", () => {
    const list = withDraft([draft("a", 1), draft("b", 2)], {
      ...draft("a", 3),
      form: { ...form, title: "New" },
    });
    expect(list.map((d) => d.id)).toEqual(["a", "b"]);
    expect(list[0].form.title).toBe("New");
    expect(withoutDraft(list, "a").map((d) => d.id)).toEqual(["b"]);
  });

  it("show each class only its own drafts", () => {
    const list = [draft("a", 1, "c1"), draft("b", 2, "c2")];
    expect(draftsOf(list, "c2").map((d) => d.id)).toEqual(["b"]);
  });

  it(`never keep more than ${DRAFTS_SIZE}`, () => {
    let list: TaskDraft[] = [];
    for (let i = 0; i < DRAFTS_SIZE + 5; i++) list = withDraft(list, draft(String(i), i));
    expect(list).toHaveLength(DRAFTS_SIZE);
    expect(list[0].id).toBe(String(DRAFTS_SIZE + 4));
  });
});
