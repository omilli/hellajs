import { describe, test, expect, vi } from "vite-plus/test";
import { signalSet, effect, flush, untracked } from "@hellajs/core";

describe("signalSet", () => {
  test("has readers wake on add and delete of their value only", () => {
    const tags = signalSet(["a"]);
    const hasA = vi.fn((present: boolean) => present);
    effect(() => hasA(tags.has("a")));
    tags.add("b");
    flush();
    expect(hasA).toHaveBeenCalledTimes(1); // Different value: no wake
    tags.delete("b");
    flush();
    expect(hasA).toHaveBeenCalledTimes(1);
    tags.delete("a");
    flush();
    expect(hasA).toHaveBeenCalledTimes(2);
    expect(hasA).toHaveBeenLastCalledWith(false);
    tags.add("a");
    flush();
    expect(hasA).toHaveBeenCalledTimes(3);
    expect(hasA).toHaveBeenLastCalledWith(true);
  });

  test("adding a present value wakes nothing", () => {
    const tags = signalSet(["a"]);
    const reader = vi.fn((value: Set<string>) => value);
    effect(() => reader(tags()));
    const hasA = vi.fn((present: boolean) => present);
    effect(() => hasA(tags.has("a")));
    tags.add("a");
    flush();
    expect(reader).toHaveBeenCalledTimes(1);
    expect(hasA).toHaveBeenCalledTimes(1);
  });

  test("size and the callable track structural changes", () => {
    const tags = signalSet<string>();
    const size = vi.fn((value: number) => value);
    effect(() => size(tags.size()));
    expect(size).toHaveBeenLastCalledWith(0);
    tags.add("a");
    flush();
    expect(size).toHaveBeenCalledTimes(2);
    const snapshot = tags();
    snapshot.add("z");
    expect(tags.size()).toBe(1); // Snapshot mutation never touches the container
    tags.add("b");
    flush();
    expect(size).toHaveBeenCalledTimes(3);
    expect(size).toHaveBeenLastCalledWith(2);
    tags.delete("a");
    flush();
    expect(tags()).toEqual(new Set(["b"]));
  });

  test("delete of an absent value returns false without waking", () => {
    const tags = signalSet(["a"]);
    const reader = vi.fn((value: Set<string>) => value);
    effect(() => reader(tags()));
    expect(tags.delete("zz")).toBe(false);
    flush();
    expect(reader).toHaveBeenCalledTimes(1);
  });

  test("forEach readers wake on structural changes", () => {
    const tags = signalSet(["a"]);
    const each = vi.fn((value: string) => value);
    effect(() => tags.forEach(each));
    expect(each).toHaveBeenCalledTimes(1);
    tags.add("b");
    flush();
    expect(each).toHaveBeenCalledTimes(3); // Full re-iteration: a + b
    tags.delete("a");
    flush();
    expect(each).toHaveBeenCalledTimes(4); // b only
  });

  test("the reconcile-setter adds missing and drops absent values", () => {
    const tags = signalSet(["a", "b"]);
    const reader = vi.fn((value: Set<string>) => value);
    effect(() => reader(tags()));
    tags(new Set(["b", "c"]));
    flush();
    expect(reader).toHaveBeenCalledTimes(2);
    expect(tags()).toEqual(new Set(["b", "c"]));
    tags(new Set(["b", "c"])); // No membership change: no wake
    flush();
    expect(reader).toHaveBeenCalledTimes(2);
    expect(tags.size()).toBe(2);
  });

  test("revives a deleted value through the reconcile setter", () => {
    const tags = signalSet(["a"]);
    const hasA = vi.fn((present: boolean) => present);
    effect(() => hasA(tags.has("a")));
    tags.delete("a");
    flush();
    expect(hasA).toHaveBeenLastCalledWith(false);
    tags(new Set(["a"]));
    flush();
    expect(hasA).toHaveBeenCalledTimes(3);
    expect(hasA).toHaveBeenLastCalledWith(true);
  });

  test("a has reader of a never-seen value wakes on its first add", () => {
    const tags = signalSet(["a"]);
    const hasB = vi.fn((present: boolean) => present);
    effect(() => hasB(tags.has("b")));
    expect(hasB).toHaveBeenLastCalledWith(false);
    tags.add("b");
    flush();
    expect(hasB).toHaveBeenCalledTimes(2);
    expect(hasB).toHaveBeenLastCalledWith(true);
  });

  test("mutations in one tick propagate once", () => {
    const tags = signalSet(["a"]);
    const reader = vi.fn((value: Set<string>) => value);
    effect(() => reader(tags()));
    tags.add("b");
    tags.delete("a");
    flush();
    expect(reader).toHaveBeenCalledTimes(2);
    expect(reader).toHaveBeenLastCalledWith(new Set(["b"]));
  });

  test("reads inside untracked subscribe to nothing", () => {
    const tags = signalSet(["a"]);
    const reader = vi.fn((present: boolean) => present);
    effect(() => reader(untracked(() => tags.has("a"))));
    tags.add("b");
    tags.delete("a");
    flush();
    expect(reader).toHaveBeenCalledTimes(1);
  });

  test("wrap converts initial values, adds, and reconcile entries", () => {
    const tags = signalSet(["a"], { wrap: (v: string) => v.toUpperCase() });
    tags.add("b");
    // The reconcile setter replaces membership: raw "a"/"b" match their wrapped forms
    tags(new Set(["a", "b", "c"]));
    expect(tags()).toEqual(new Set(["A", "B", "C"]));
    tags(new Set(["c"]));
    expect(tags()).toEqual(new Set(["C"])); // Wrapped "c" survives; A and B are absent from the input
  });

  test("wrapped values key membership, so raw lookups miss", () => {
    const tags = signalSet<unknown>(["a"], { wrap: (v) => ({ id: v }) });
    expect(tags.has("a")).toBe(false); // Raw value never entered membership
    const member = [...tags()][0]!;
    expect(tags.has(member)).toBe(true); // The wrapped member matches
    expect(tags.delete("a")).toBe(false);
    expect(tags.size()).toBe(1);
  });

  test("throws on structurally invalid input", () => {
    expect(() => signalSet(42 as unknown as Iterable<number>)).toThrow(
      "[core] signalSet: initial must be iterable, received number",
    );
    const tags = signalSet([1, 2, 3]);
    expect(() => tags(42 as unknown as Set<number>)).toThrow(
      "[core] signalSet: value must be a Set, received number",
    );
    expect(tags.size()).toBe(3); // The rejected input leaves membership untouched
  });

  test("a rejected reconcile argument never wipes membership or wakes readers", () => {
    const tags = signalSet(["a", "b"]);
    const reader = vi.fn(() => tags.forEach((value: string) => value));
    effect(reader);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(() => tags(42 as unknown as Set<string>)).toThrow(
      "[core] signalSet: value must be a Set, received number",
    );
    flush();
    expect(tags.size()).toBe(2);
    expect(reader).toHaveBeenCalledTimes(1);
  });

  test("accepts the valid input boundaries", () => {
    expect(signalSet<string>().size()).toBe(0);
    expect(signalSet([1, 2, 3]).size()).toBe(3); // An array is a legal iterable seed
    const tags = signalSet(["a"]);
    tags(new Set()); // Reconciling to an empty Set is a legal structural write
    expect(tags.size()).toBe(0);
  });

  test.each([
    ["equals", 1, "equals must be a function, received number"],
    ["wrap", "x", "wrap must be a function, received string"],
    ["merge", true, "merge must be a function, received boolean"],
  ] as const)("throws when the %s option is not a function", (option, value, message) => {
    expect(() =>
      signalSet(["a"], { [option]: value } as unknown as Parameters<typeof signalSet>[1]),
    ).toThrow(`[core] signalSet: ${message}`);
  });
});
