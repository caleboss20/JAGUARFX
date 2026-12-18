import { expect, it } from "vitest";
import { exampleClasses } from "../../shared/example/example-class";
import { hasWords, isFinished, isNeeding, studentCards } from "../students-list";

const now = Date.parse("2026-12-18T12:00Z");
const cards = studentCards(exampleClasses(now), now);

it("gives every student of every class a card, those who need the mentor first", () => {
  expect(cards).toHaveLength(11);
  const needing = cards.map(isNeeding);
  expect(needing).toEqual([...needing].sort((x, y) => Number(y) - Number(x)));
  expect(needing[0]).toBe(true);
  expect(cards.some(isFinished)).toBe(true);
});

it("says their level, and never counts more kept trades than trades", () => {
  const [london] = exampleClasses(now);
  const names = london.cls.levels.map((l) => l.name);
  for (const c of cards.filter((x) => x.cls.id === london.cls.id && x.level))
    expect(names).toContain(c.level);
  for (const c of cards) expect(c.kept).toBeLessThanOrEqual(c.trades);
  expect(cards.some((c) => c.trades > 0)).toBe(true);
});

it("has a card for a student with no assignment, no trades and no levels", () => {
  const [{ cls }] = exampleClasses(now);
  const empty = { ...cls, assignments: [], levels: [], moves: [] };
  const student = { id: "a", name: "Ama", trades: [] };
  expect(studentCards([{ cls: empty, students: [student] }], now)).toEqual([
    { cls: empty, student, level: null, progress: undefined, asked: 0, trades: 0, kept: 0 },
  ]);
});

it("finds a name by any part of it, in any order, without capitals or accents", () => {
  expect(hasWords("Efua Mensah", "mensah ef")).toBe(true);
  expect(hasWords("Kófi Anan", " kofi ")).toBe(true);
  expect(hasWords("Efua Mensah", "")).toBe(true);
  expect(hasWords("Efua Mensah", "efua osei")).toBe(false);
});

it("stays quick with 500 students", () => {
  const [{ cls, students }] = exampleClasses(now);
  const many = Array.from({ length: 500 }, (_, i) => ({
    ...students[i % students.length],
    id: String(i),
  }));
  const before = performance.now();
  expect(studentCards([{ cls, students: many }], now)).toHaveLength(500);
  expect(performance.now() - before).toBeLessThan(1500);
});
