import fs from "node:fs";
import path from "node:path";
import {
  logger,
  packagesDir,
  pluginsDir,
  changesetDir,
  projectRoot,
  getPackageDirectories,
  getPluginDirectories,
  fileExistsSync,
  walkFiles,
} from "./utils/index.ts";

/** Ban set: em dash (U+2014), en dash (U+2013), and their HTML entities. Case-insensitive. */
const DASH_PATTERN = /—|–|&mdash;|&ndash;|&#8212;|&#8213;|&#x2014;|&#x2013;/i;

interface Violation {
  file: string;
  line: number;
}

/**
 * Collects the user-facing files the ban applies to (allowlist-include, so
 * agent-only files never trip the guard): root + site READMEs, every `.mdx`
 * under each package's `docs/`, each package's `README.md`, `CHANGELOG.md`,
 * and `{pkg}-comparison.md`, every plugin's `README.md`, every example's
 * `tutorial.mdx`, the site's pages under `docs/src/pages`, and `.changeset/*.md`.
 * @returns Array of absolute file paths to scan
 */
function collectScanFiles(): string[] {
  const results: string[] = [];

  /**
   * Pushes a file onto the results if it exists.
   * @param filePath Absolute path to a candidate file
   */
  const pushIfExists = (filePath: string): void => {
    if (fileExistsSync(filePath)) results.push(filePath);
  };

  pushIfExists(path.join(projectRoot, "README.md"));
  pushIfExists(path.join(projectRoot, "docs", "README.md"));

  for (const pkg of getPackageDirectories()) {
    const pkgDir = path.join(packagesDir, pkg);
    results.push(...walkFiles(path.join(pkgDir, "docs"), [".mdx"]));
    pushIfExists(path.join(pkgDir, "README.md"));
    pushIfExists(path.join(pkgDir, "CHANGELOG.md"));
    pushIfExists(path.join(pkgDir, `${pkg}-comparison.md`));
  }

  for (const plugin of getPluginDirectories()) {
    pushIfExists(path.join(pluginsDir, plugin, "README.md"));
  }

  const examplesDir = path.join(projectRoot, "examples");
  if (fileExistsSync(examplesDir)) {
    for (const entry of fs.readdirSync(examplesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      pushIfExists(path.join(examplesDir, entry.name, "tutorial.mdx"));
    }
  }

  results.push(...walkFiles(path.join(projectRoot, "docs", "src", "pages"), [".mdx"]));

  if (fileExistsSync(changesetDir)) {
    for (const name of fs.readdirSync(changesetDir)) {
      if (name.endsWith(".md")) results.push(path.join(changesetDir, name));
    }
  }

  return results;
}

/**
 * Scans one file line-by-line for the ban pattern, fences included
 * (tutorial code comments are user-visible).
 * @param filePath Absolute path to the file to scan
 * @returns Violations as repo-relative path + 1-indexed line number
 */
function scanFile(filePath: string): Violation[] {
  const rel = path.relative(projectRoot, filePath);
  const hits: Violation[] = [];
  const lines = fs.readFileSync(filePath, "utf-8").split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (DASH_PATTERN.test(lines[i]!)) hits.push({ file: rel, line: i + 1 });
  }
  return hits;
}

/** CLI entry: scan user-facing docs for em/en dashes, report each line, exit. */
async function main(): Promise<void> {
  try {
    const files = collectScanFiles();
    const violations: Violation[] = [];
    for (const file of files) {
      violations.push(...scanFile(file));
    }

    if (violations.length === 0) {
      logger.success(`No em/en dashes in user-facing docs (${files.length} files scanned)`);
      process.exit(0);
    }

    logger.info(`Em/en dash ban violated on ${violations.length} line(s):`);
    for (const v of violations) {
      logger.info(`${v.file}:${v.line}`);
    }
    process.exit(1);
  } catch (error) {
    logger.error("Em-dash guard failed", error as Error);
    process.exit(1);
  }
}

if (process.argv[1] === import.meta.filename) {
  main().catch((error: Error) => {
    logger.error("Fatal error:", error);
    process.exit(1);
  });
}
