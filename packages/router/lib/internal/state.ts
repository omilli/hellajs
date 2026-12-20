import { signal } from "./core";
import type {
  GlobalHooks,
  Routes,
  Redirect,
  HistoryMode,
  ScrollBehavior,
  RouterConfig,
} from "../types";

/**
 * Signal containing the current route map.
 * @internal
 */
export const routes = signal<Routes>({});

/**
 * Signal containing global hooks configuration.
 * @internal
 */
export const hooks = signal<GlobalHooks>({});

/**
 * Signal containing redirect rules.
 * @internal
 */
export const redirects = signal<Redirect[]>([]);

/**
 * Signal containing the not found handler.
 * @internal
 */
export const notFound = signal<RouterConfig["notFound"] | null>(null);

/**
 * Signal containing the current history mode.
 * @internal
 */
export const mode = signal<HistoryMode>("history");

/**
 * Signal containing the base path stripped from URLs on read and re-added on history commits.
 * @internal
 */
export const base = signal<string>("");

/**
 * Signal containing scroll behavior configuration.
 * @internal
 */
export const scrollBehavior = signal<ScrollBehavior | undefined>(undefined);

/**
 * Path before the current navigation — seeded with the initial path (the scroll no-op on init),
 * advanced by `handleScroll` on every scroll-eligible commit, read as the custom scroll fn's `from`,
 * and replace-stated back by the popstate/hashchange handlers after a cancelled pop.
 * @internal
 */
export const previousPath = signal<string>("/");

/**
 * Signal enabling meta inheritance through nested route chains.
 * When true, parent route meta cascades down to child routes.
 * @internal
 */
export const inheritMeta = signal<boolean>(false);
