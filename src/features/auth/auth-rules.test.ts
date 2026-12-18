import { describe, expect, it } from "vitest";
import {
  afterConfirming,
  friendlyError,
  lockLeft,
  passwordProblem,
  passwordStrength,
  safeNext,
} from "./auth-rules";

describe("password rules", () => {
  it("asks for 8 characters with a letter and a number", () => {
    expect(passwordProblem("abc1")).toMatch(/8 characters/);
    expect(passwordProblem("abcdefgh")).toMatch(/letter and one number/);
    expect(passwordProblem("12345679")).toMatch(/letter and one number/);
    expect(passwordProblem("goldbar77")).toBeNull();
  });
  it("refuses common passwords and your email name", () => {
    expect(passwordProblem("Password123")).toMatch(/first passwords/);
    expect(passwordProblem("kwame2026x", "kwame@mail.com")).toMatch(/email name/);
  });
  it("rates strength", () => {
    expect(passwordStrength("goldbar7")).toBe(0);
    expect(passwordStrength("Goldbar7x")).toBe(1);
    expect(passwordStrength("Gold-bar-77-up")).toBe(2);
  });
});

describe("wrong passwords", () => {
  it("waits a minute after 5 in a row", () => {
    expect(lockLeft(4, 1000, 2000)).toBe(0);
    expect(lockLeft(5, 1000, 31_000)).toBe(30_000);
    expect(lockLeft(5, 1000, 70_000)).toBe(0);
  });
});

describe("errors in plain words", () => {
  it("translates Supabase messages", () => {
    expect(friendlyError("Invalid login credentials")).toBe("That email or password isn't right.");
    expect(friendlyError("User already registered")).toMatch(/already an account/);
    expect(friendlyError("Email not confirmed")).toMatch(/confirm your email/);
    expect(friendlyError('Email address "a@example.com" is invalid')).toMatch(/can't receive mail/);
    expect(
      friendlyError("For security purposes, you can only request this after 42 seconds."),
    ).toMatch(/Wait 42 seconds/);
    expect(friendlyError("email rate limit exceeded")).toMatch(/this hour/);
    expect(friendlyError("weird")).toMatch(/Something went wrong/);
  });
});

describe("safeNext", () => {
  it("keeps pages on this site", () => {
    expect(safeNext("/trade")).toBe("/trade");
    expect(safeNext("/real/journal?tab=2#x")).toBe("/real/journal?tab=2#x");
  });
  it("refuses anything that leaves it", () => {
    for (const n of [null, "", "//x.com", "/\\x.com", "https://x.com", "javascript:1", "/\t/x.com"])
      expect(safeNext(n)).toBe("/dashboard");
  });
});

it("brings a student back to their mentor's invite after the confirmation email", () => {
  expect(afterConfirming("/join/abc")).toBe("/join/abc");
  // Other pages may not be on Supabase's allowed list yet.
  for (const next of ["/dashboard", "/trade", "/joined", "/"])
    expect(afterConfirming(next)).toBe("/dashboard");
});
