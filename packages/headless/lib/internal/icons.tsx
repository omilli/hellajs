/**
 * The decorative icons the component families share (refs/icons/*): one
 * builder per shape, stamped with the calling part's `data-slot`. Every call
 * returns a fresh element tree so reactive swaps never share nodes between
 * clones.
 */

/**
 * The check icon (refs/icons/check.svg).
 * @internal
 * @param slot The `data-slot` the calling part is styled through.
 */
export const checkIcon = (slot: string): JSX.Element => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    data-slot={slot}
  >
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

/**
 * The circle icon (refs/icons/circle.svg).
 * @internal
 * @param slot The `data-slot` the calling part is styled through.
 */
export const circleIcon = (slot: string): JSX.Element => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    data-slot={slot}
  >
    <circle cx="12" cy="12" r="10" />
  </svg>
);

/**
 * The chevron-down icon (refs/icons/chevron-down.svg).
 * @internal
 * @param slot The `data-slot` the calling part is styled through.
 */
export const chevronDownIcon = (slot: string): JSX.Element => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    data-slot={slot}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/**
 * The chevron-up icon (refs/icons/chevron-up.svg).
 * @internal
 * @param slot The `data-slot` the calling part is styled through.
 */
export const chevronUpIcon = (slot: string): JSX.Element => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    data-slot={slot}
  >
    <path d="m18 15-6-6-6 6" />
  </svg>
);

/**
 * The chevron-right icon (refs/icons/chevron-right.svg).
 * @internal
 * @param slot The `data-slot` the calling part is styled through.
 */
export const chevronRightIcon = (slot: string): JSX.Element => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    data-slot={slot}
  >
    <path d="m9 18 6-6-6-6" />
  </svg>
);

/**
 * The clear icon (refs/icons/x.svg).
 * @internal
 * @param slot The `data-slot` the calling part is styled through.
 */
export const clearIcon = (slot: string): JSX.Element => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    data-slot={slot}
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);
