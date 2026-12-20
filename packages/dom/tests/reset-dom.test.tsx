import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { resetTestState } from "@utils/test-helpers.js";
import { mount, onError, resetDom } from "@hellajs/dom";
import { withCapturedConsole } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("resetDom", () => {
  test("clears error-handler registry", () => {
    const handler = vi.fn(() => null);
    onError(handler);
    resetDom();
    const throwAfterReset = () => {
      throw new Error("after reset");
    };
    const { errors } = withCapturedConsole(() => {
      mount(<div>{throwAfterReset}</div>);
      expect(handler).not.toHaveBeenCalled();
    });
    // no handlers left → dispatchError logs instead of routing to the stale handler
    expect(errors.length).toBe(1);
  });
});
