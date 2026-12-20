import { expect } from "vite-plus/test";
import { resetTestState, setupContainer } from "@utils/test-helpers.js";

export const renderInto = (container: HTMLElement) => (content: string) => {
  container.textContent = content;
};

export const setupRouterEnv = (
  pageUrl = "http://localhost/",
): {
  container: HTMLDivElement;
  render: (content: string) => void;
} => {
  resetTestState();
  const container = setupContainer();
  const render = renderInto(container);
  // A real document URL — pushState/replaceState do not move `pathname` off
  // about:blank's "blank", which init/popstate simulations rely on.
  window.location.href = pageUrl;
  return { container, render };
};

export const expectLoggedError = (
  sup: { errors: [string, unknown][] },
  prefix: string,
  message?: string,
): void => {
  expect(
    sup.errors.some(
      ([p, e]) =>
        p === prefix && e instanceof Error && (message === undefined || e.message === message),
    ),
  ).toBe(true);
};

export const clickAnchor = (
  href: string,
  options: { target?: string; download?: boolean; event?: MouseEventInit } = {},
): MouseEvent => {
  const el = document.createElement("a");
  el.href = href;
  if (options.target !== undefined) el.target = options.target;
  if (options.download) el.setAttribute("download", "");
  el.textContent = "Link";
  document.body.appendChild(el);
  const event = new MouseEvent("click", options.event ?? { bubbles: true, cancelable: true });
  el.dispatchEvent(event);
  return event;
};
