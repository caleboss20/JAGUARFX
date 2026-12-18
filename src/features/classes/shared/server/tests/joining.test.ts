import { describe, expect, it } from "vitest";
import { isDataKey } from "@/features/auth/data-owner";
import { exampleClasses } from "../../example/example-class";
import { INVITES_KEY, readInvites } from "../invites";
import {
  findLink,
  isLink,
  joinProblem,
  linkProblem,
  readCard,
  readJoined,
  readMembers,
  sameSettings,
  settingsOf,
} from "../joining";

const ZONE = "Africa/Accra";
const LINK = "0123456789abcdef0123456789abcdef";
const [{ cls }] = exampleClasses(Date.UTC(2026, 11, 18));

describe("the invite", () => {
  it("never leaves this device with the cloud save", () => {
    expect(isDataKey(INVITES_KEY)).toBe(false);
  });
  it("is read safely", () => {
    const good = { link: LINK, code: "ABCD-2345", madeAt: 5 };
    expect(
      readInvites(JSON.stringify({ a: good, b: { ...good, link: "/evil" }, c: null })),
    ).toEqual({ a: good });
    for (const raw of ["", "{", "5", "[]"]) expect(readInvites(raw)).toEqual({});
  });
  it("takes only links the database could have made", () => {
    expect(isLink(LINK)).toBe(true);
    for (const v of ["", LINK.toUpperCase(), `${LINK}0`, `${LINK}\n`, null, 5])
      expect(isLink(v)).toBe(false);
  });
});

describe("a link pasted inside the app", () => {
  it("is found in an address, in a message, or alone", () => {
    for (const text of [
      `https://jaguarfx.vercel.app/join/${LINK}`,
      `Hi! Join here: jaguarfx.vercel.app/join/${LINK}. Code later`,
      ` ${LINK.toUpperCase()} `,
    ])
      expect(findLink(text)).toBe(LINK);
  });
  it("is refused when it isn't one, with the reason", () => {
    for (const text of ["", "ABCD-2345", `${LINK}0`, LINK.slice(1)])
      expect(findLink(text)).toBeNull();
    for (const code of ["ABCD-2345", "abcd2345", " ABCD 2345 "])
      expect(linkProblem(code)).toContain("the code");
    expect(linkProblem("https://example.com")).toContain("isn't a Jaguar invite link");
  });
});

describe("what the database keeps of a class", () => {
  it("is its settings, without assignments or who is on which level", () => {
    const keys = Object.keys(settingsOf(cls));
    for (const own of ["id", "createdAt", "assignments", "moves"]) expect(keys).not.toContain(own);
    expect(settingsOf(cls)).toMatchObject({ name: cls.name, levels: cls.levels });
  });
  it("is compared whatever order its keys are in", () => {
    expect(sameSettings({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 })).toBe(true);
    expect(sameSettings({ a: [1, 2] }, { a: [2, 1] })).toBe(false);
    expect(sameSettings({ a: null }, {})).toBe(false);
  });
});

describe("answers from the database", () => {
  it("shows a student the class, and where they stand", () => {
    const card = readCard({ card: settingsOf(cls), mine: false, status: "waiting" }, ZONE);
    expect(card).toMatchObject({ isMine: false, status: "waiting" });
    expect(card?.settings.name).toBe(cls.name);
    expect(readCard({ card: settingsOf(cls), status: "boss" }, ZONE)?.status).toBeNull();
  });
  it("reads a dead link or a damaged class as no class", () => {
    for (const v of [null, {}, { card: null }, { card: { name: "x" } }, "no"])
      expect(readCard(v, ZONE)).toBeNull();
  });
  it("leaves out members and classes it can't recognise", () => {
    const row = { class_id: "c", student: "s", name: "Ama", status: "in" };
    const asked_at = "2026-12-18T10:00:00Z";
    expect(
      readMembers([{ ...row, asked_at }, row, { ...row, asked_at, status: "boss" }, null]),
    ).toEqual([
      {
        classId: "c",
        id: "s",
        name: "Ama",
        status: "in",
        placed: null,
        askedAt: Date.parse(asked_at),
      },
    ]);
    const joined = { class_id: "c", status: "in", card: settingsOf(cls) };
    expect(readJoined([joined, { ...joined, card: {} }], ZONE)).toHaveLength(1);
    expect(readJoined(null, ZONE)).toEqual([]);
  });
  it("turns each refusal into words, and stays quiet when there is none", () => {
    for (const fine of ["waiting", "in", "refused"]) expect(joinProblem(fine)).toBeNull();
    for (const bad of ["wrong", "locked", "full", "ended", "name", "own", "constructor", null])
      expect(typeof joinProblem(bad)).toBe("string");
    expect(joinProblem("wrong")).toContain("code");
  });
});
