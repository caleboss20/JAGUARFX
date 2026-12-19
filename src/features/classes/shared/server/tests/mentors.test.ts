import { describe, expect, it } from "vitest";
import {
  channelName,
  EMPTY_REGISTRATION,
  readMentor,
  readStanding,
  registerProblem,
  registrationProblems,
  tidyRegistration,
  type Registration,
} from "../mentors";

const GOOD: Registration = {
  name: " Ama  Mensah ",
  academy: "",
  channels: [
    { on: "telegram", name: "https://t.me/londonopen/" },
    { on: "x", name: "" },
  ],
  trading: "3 to 5",
  teaching: "1 to 2",
  students: "11 to 50",
  style: "Liquidity",
};

describe("registering as a mentor", () => {
  it("takes the name out of whatever was typed", () => {
    for (const typed of ["@ama.fx", "ama.fx", "https://youtube.com/@ama.fx", "x.com/ama.fx?s=20"])
      expect(channelName(typed)).toBe("ama.fx");
  });
  it("tidies good answers, and drops an empty channel", () => {
    const tidy = tidyRegistration(GOOD);
    expect(tidy.name).toBe("Ama Mensah");
    expect(tidy.channels).toEqual([{ on: "telegram", name: "londonopen" }]);
    expect(registrationProblems(tidy)).toEqual({});
  });
  it("says what is missing, and that the academy may be", () => {
    const problems = registrationProblems(tidyRegistration(EMPTY_REGISTRATION));
    expect(Object.keys(problems).sort()).toEqual(
      ["channels", "name", "students", "style", "teaching", "trading"].sort(),
    );
  });
  it("refuses a web address where a name belongs", () => {
    expect(registrationProblems({ ...GOOD, name: "see evil.com" }).name).toBeTruthy();
    expect(
      registrationProblems({ ...GOOD, channels: [{ on: "x", name: "a b<script>" }] }).channels,
    ).toBeTruthy();
  });
  it("never claims more than the database says", () => {
    expect(readStanding("king")).toBe("starter");
    expect(readStanding(undefined)).toBe("starter");
    expect(readStanding("verified")).toBe("verified");
  });
  it("reads an odd row without breaking, and no row as not registered", () => {
    expect(readMentor([])).toBeNull();
    expect(readMentor(null)).toBeNull();
    const odd = readMentor([{ standing: 3, about: { trading: "toString", channels: "x" } }]);
    expect(odd).toMatchObject({ standing: "starter", proof: "", about: { trading: "" } });
  });
  it("turns every answer into words", () => {
    expect(registerProblem("ok")).toBeNull();
    expect(registerProblem("email")).toMatch(/email/);
    expect(registerProblem("constructor")).toMatch(/check your answers/);
  });
});
