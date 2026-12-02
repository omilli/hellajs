import {
  constants,
  existsSync,
  mkdirSync,
  promises as fs,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import type { Dirent } from "node:fs";
import path from "node:path";

/** Whether `filePath` exists; any error reads as absent. */
export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/** Create `dirPath` and any missing parents; a no-op when it exists. */
export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true });
}

/**
 * Read and parse a JSON file.
 * @template T Shape the parsed value is typed as
 */
export async function readJson<T = unknown>(filePath: string): Promise<T> {
  const content = await fs.readFile(filePath, "utf8");
  return JSON.parse(content);
}

/** Write `data` to `filePath` as JSON with 2-space indentation. */
export async function writeJson(filePath: string, data: unknown): Promise<void> {
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

/**
 * List every file under `dir`, recursively, whose basename matches `pattern`.
 * A missing or unreadable directory yields an empty array.
 * @param dir Directory to walk
 * @param pattern Tested against each entry's basename
 * @returns Joined paths of the matching files, in readdir order
 */
export async function scanDirRecursive(dir: string, pattern: RegExp): Promise<string[]> {
  const files: string[] = [];
  const entries = await fs
    .readdir(dir, { withFileTypes: true })
    .catch(() => [] as Awaited<ReturnType<typeof fs.readdir>>);
  for (const entry of entries) {
    const name = entry.name as string;
    const fullPath = path.join(dir, name);
    if (entry.isDirectory()) {
      files.push(...(await scanDirRecursive(fullPath, pattern)));
    } else if (entry.isFile() && pattern.test(name)) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * Whether `filePath` exists; any error reads as absent. The synchronous twin
 * of `fileExists` for synchronous guards.
 * @param filePath Path to test
 * @returns True when the path is reachable
 */
export function fileExistsSync(filePath: string): boolean {
  return existsSync(filePath);
}

/**
 * Create `dirPath` and any missing parents; a no-op when it exists.
 * @param dirPath Directory to create
 */
export function ensureDirSync(dirPath: string): void {
  mkdirSync(dirPath, { recursive: true });
}

/**
 * Read and parse a JSON file.
 * @template T Shape the parsed value is typed as
 * @param filePath Path to the JSON file
 * @returns The parsed value typed as `T`
 */
export function readJsonSync<T = unknown>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

/**
 * Write `data` to `filePath` as JSON with 2-space indentation.
 * @param filePath Path of the file to write
 * @param data Value to serialize
 */
export function writeJsonSync(filePath: string, data: unknown): void {
  writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

/**
 * List every file under `dir`, recursively, in readdir order, skipping the
 * directories named in `opts.exclude`. A missing or unreadable directory
 * yields an empty array.
 * @param dir Directory to walk
 * @param exts Only collect files with one of these extensions; every file when omitted
 * @param opts.exclude Directory names to skip (`node_modules` and `dist` by default)
 * @returns Joined paths of the collected files, depth-first in readdir order
 */
export function walkFiles(
  dir: string,
  exts?: readonly string[],
  opts: { exclude?: readonly string[] } = {},
): string[] {
  const exclude = opts.exclude ?? ["node_modules", "dist"];
  const files: string[] = [];
  let entries: Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (exclude.includes(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(fullPath, exts, opts));
    } else if (entry.isFile() && (!exts || exts.includes(path.extname(entry.name)))) {
      files.push(fullPath);
    }
  }
  return files;
}
