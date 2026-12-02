import fs from "node:fs";
import path from "node:path";
import {
  fileExistsSync,
  getPackageDirectories,
  getPluginDirectories,
  packagesDir,
  pluginsDir,
  projectRoot,
  walkFiles,
} from "../utils/index.ts";

/**
 * The docs corpus every check reads: the site, demo, guide, example, and nav
 * path constants, the null-returning file read the checks share, and the two
 * collectors — `collectMdxCorpus` for the mdx checks, `collectObjectLiteralCorpus`
 * for the markdown files check 8 adds. No CLI entry.
 */

/** Site pages root (`docs/src/pages`). */
export const docsPagesDir = path.join(projectRoot, "docs", "src", "pages");
/** Site demos root (`docs/src/demos`); check 8 scans its View Code sources. */
export const demosDir = path.join(projectRoot, "docs", "src", "demos");
/** Style guides root (`guides`); its markdown files join check 8. */
const guidesDir = path.join(projectRoot, "guides");
/** Examples root (`examples`); each `tutorial.mdx` joins the mdx corpus. */
export const examplesDir = path.join(projectRoot, "examples");
/** The site nav (`docs/src/nav.ts`); check 5 reads it both ways. */
export const navFile = path.join(projectRoot, "docs", "src", "nav.ts");

/**
 * Reads a file as UTF-8, returning `null` if unreadable. Keeps `main` to a single
 * top-level try/catch — per-file read failures are absorbed here.
 * @param filePath Absolute path to the file
 * @returns The file contents, or `null` if unreadable
 */
export function readFileOrNull(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Collects every `.mdx` the fence-parity check covers: package docs, example
 * tutorials, and site pages.
 * @returns Array of absolute file paths
 */
export function collectMdxCorpus(): string[] {
  const files: string[] = [];
  for (const pkg of getPackageDirectories()) {
    files.push(...walkFiles(path.join(packagesDir, pkg, "docs"), [".mdx"]));
  }
  for (const example of fs.readdirSync(examplesDir, { withFileTypes: true })) {
    if (!example.isDirectory()) continue;
    const tutorial = path.join(examplesDir, example.name, "tutorial.mdx");
    if (fileExistsSync(tutorial)) files.push(tutorial);
  }
  files.push(...walkFiles(docsPagesDir, [".mdx"]));
  return files;
}

/**
 * Markdown files check 8 scans beyond the mdx corpus: root and site READMEs,
 * every package's `README.md` and `{pkg}-comparison.md`, every plugin's
 * `README.md`, and `guides/*.md` (the rule's own examples obey the rule).
 * @returns Absolute file paths
 */
export function collectObjectLiteralCorpus(): string[] {
  const files: string[] = [];
  const pushIfExists = (file: string): void => {
    if (fileExistsSync(file)) files.push(file);
  };
  pushIfExists(path.join(projectRoot, "README.md"));
  pushIfExists(path.join(projectRoot, "docs", "README.md"));
  for (const pkg of getPackageDirectories()) {
    const pkgDir = path.join(packagesDir, pkg);
    pushIfExists(path.join(pkgDir, "README.md"));
    pushIfExists(path.join(pkgDir, `${pkg}-comparison.md`));
  }
  for (const plugin of getPluginDirectories()) {
    pushIfExists(path.join(pluginsDir, plugin, "README.md"));
  }
  files.push(...walkFiles(guidesDir, [".md"]));
  return files;
}
