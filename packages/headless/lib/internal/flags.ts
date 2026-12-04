import { isFunction } from "@hellajs/core";
import type { HellaPrimitive } from "@hellajs/dom";

/**
 * Resolves a boolean-or-accessor flag: an accessor reads live, a boolean
 * reads statically, anything else reads false.
 * @internal
 * @param value The flag to resolve.
 * @returns The resolved boolean.
 */
export function resolveFlag(value: boolean | (() => boolean) | undefined): boolean {
  return isFunction(value) ? value() : value === true;
}

/**
 * Resolves a manual-composition override against the factory-owned default:
 * an explicit override (accessor or boolean) wins, an undefined one reads
 * the fallback.
 * @internal
 * @param override The component prop's override flag.
 * @param fallback Resolves the factory-owned default.
 * @returns The resolved boolean.
 */
export function resolveOverride(
  override: boolean | (() => boolean) | undefined,
  fallback: () => boolean,
): boolean {
  if (override === undefined) return fallback();
  return isFunction(override) ? override() : override;
}

/**
 * Reads an attr-map pass-through field (`HellaPrimitive<boolean>`): a getter
 * reads live, anything else reads by truthiness. The gate that pairs with
 * `disabled={disabled}`; `resolveFlag` is for the `boolean | accessor` prop
 * contracts.
 * @internal
 * @param value The attr-map field to read.
 * @returns The resolved boolean.
 */
export function readFlag(value: HellaPrimitive<boolean> | undefined): boolean {
  return isFunction(value) ? Boolean(value()) : Boolean(value);
}
