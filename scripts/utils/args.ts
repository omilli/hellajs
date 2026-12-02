/**
 * Splits CLI argv into positionals and flags: every `--`-prefixed arg is a
 * flag, kept verbatim (boolean `--clean` and `--key=value` alike); every other
 * arg is a positional, in argv order. Entries read the first positional as the
 * package or scope name to act on.
 * @param argv Raw argv after the script path (`process.argv` from index 2)
 * @returns Positionals in order and flags verbatim
 */
export function parseArgs(argv: readonly string[]): {
  positionals: string[];
  flags: string[];
} {
  const positionals = argv.filter((arg) => !arg.startsWith("--"));
  const flags = argv.filter((arg) => arg.startsWith("--"));
  return { positionals, flags };
}
