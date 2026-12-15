import { describe, test, expect, beforeEach } from "vite-plus/test";
import { resetTestState } from "@utils/test-helpers.js";
import { vars, removeVars } from "@hellajs/css";
import { getVarsSheet } from "./helpers";

// Read fresh each time: a rewrite replaces the rule object, so a captured
// CSSStyleRule keeps reading the detached rule.
const rootColor = () =>
  (getVarsSheet().cssRules[0] as CSSStyleRule).style.getPropertyValue("--color");

beforeEach(() => {
  resetTestState();
});

describe("vars LRU", () => {
  test("LRU eviction discards oldest entry at capacity", () => {
    const first = vars({ key0: "value0" });
    const last = vars({ key99: "value99" });

    for (let i = 1; i < 99; i++) {
      vars({ [`key${i}`]: `value${i}` });
    }

    vars({ overflow: "evicted" });

    const stillCached = vars({ key99: "value99" });
    expect(stillCached).toBe(last);

    const recomputed = vars({ key0: "value0" });
    expect(recomputed).not.toBe(first);
    expect(recomputed.key0).toBe("var(--key-0)");
  });

  test("LRU promotes entry on access, protecting it from eviction", () => {
    const first = vars({ key0: "value0" });
    const second = vars({ key1: "value1" });

    for (let i = 2; i < 100; i++) {
      vars({ [`key${i}`]: `value${i}` });
    }

    const promoted = vars({ key0: "value0" });
    expect(promoted).toBe(first);

    vars({ overflow: "evicted" });

    const stillCached = vars({ key0: "value0" });
    expect(stillCached).toBe(first);

    const evicted = vars({ key1: "value1" });
    expect(evicted).not.toBe(second);
    expect(evicted.key1).toBe("var(--key-1)");
  });

  test("LRU eviction followed by re-registration preserves the reference count", () => {
    const varsObj = { color: "red" };
    vars(varsObj);
    vars(varsObj);

    for (let i = 1; i <= 100; i++) {
      vars({ [`k${i}`]: `v${i}` });
    }

    // Cache entry was evicted; the re-call must join the surviving refCount (2),
    // not reset it to 1.
    vars(varsObj);
    expect(rootColor()).toBe("red");

    removeVars(varsObj);
    expect(rootColor()).toBe("red");

    removeVars(varsObj);
    removeVars(varsObj);
    expect(rootColor()).toBe("");
  });
});
