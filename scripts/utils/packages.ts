import fs from "node:fs";
import path from "node:path";
import { packagesDir, pluginsDir, changesetDir } from "./paths.ts";
import { fileExistsSync } from "./fs.ts";

interface PackageEntry {
  name: string;
  version: string;
  path: string;
  packageJson: Record<string, unknown>;
  type: string;
}

/**
 * Every workspace under `packages/` (type `package`) and `plugins/`
 * (type `plugin`), each carrying its parsed `package.json`.
 */
export function getAllPackages(): PackageEntry[] {
  const packages: PackageEntry[] = [];

  packages.push(...getPackagesFromDirectory(packagesDir, "package"));
  packages.push(...getPackagesFromDirectory(pluginsDir, "plugin"));

  return packages;
}

/**
 * The workspace entries directly under `directory`: every immediate
 * subdirectory holding a `package.json`. Empty when `directory` is missing.
 * @param directory Workspace root to list
 * @param type Discriminator stored on each entry (`package` or `plugin`)
 */
function getPackagesFromDirectory(directory: string, type: string): PackageEntry[] {
  if (!fileExistsSync(directory)) {
    return [];
  }

  const packageDirs = fs.readdirSync(directory).filter((dir) => {
    const packagePath = path.join(directory, dir);
    return (
      fs.statSync(packagePath).isDirectory() &&
      fileExistsSync(path.join(packagePath, "package.json"))
    );
  });

  return packageDirs.map((dir) => {
    const packagePath = path.join(directory, dir);
    const packageJsonPath = path.join(packagePath, "package.json");
    const raw = fs.readFileSync(packageJsonPath, "utf8");
    const packageJson = JSON.parse(raw);

    return {
      name: packageJson.name as string,
      version: packageJson.version as string,
      path: packagePath,
      packageJson,
      type,
    };
  });
}

/** Names of the workspace directories under `packages/`. */
export function getPackageDirectories(): string[] {
  return getWorkspaceDirectories(packagesDir);
}

/**
 * Lists the workspace directories under `directory`: every immediate
 * subdirectory holding a `package.json` (names only, no path). An empty array
 * when `directory` does not exist.
 * @param directory Absolute path to a workspace root (`packages/` or `plugins/`)
 * @returns Directory names in readdir order
 */
export function getWorkspaceDirectories(directory: string): string[] {
  if (!fileExistsSync(directory)) {
    return [];
  }

  return fs.readdirSync(directory).filter((pkg) => {
    const pkgDir = path.join(directory, pkg);
    return fs.statSync(pkgDir).isDirectory() && fileExistsSync(path.join(pkgDir, "package.json"));
  });
}

/**
 * Lists the plugin directories under `plugins/` (names only, no path).
 * @returns Directory names in readdir order
 */
export function getPluginDirectories(): string[] {
  return getWorkspaceDirectories(pluginsDir);
}

/**
 * Unique published package names cited in the frontmatter of `.changeset/*.md`
 * (excluding `README.md`). Empty when the directory is missing.
 */
export function getPackagesWithChangesets(): string[] {
  if (!fileExistsSync(changesetDir)) {
    return [];
  }

  const changesetFiles = fs
    .readdirSync(changesetDir)
    .filter((file) => file.endsWith(".md") && file !== "README.md");

  const packagesWithChanges = new Set<string>();

  for (const file of changesetFiles) {
    const content = fs.readFileSync(path.join(changesetDir, file), "utf8");
    const frontmatter = content.split("---")[1];
    if (frontmatter) {
      const lines = frontmatter.split("\n");
      for (const line of lines) {
        if (line.includes(":")) {
          const [pkg = ""] = line.split(":");
          const cleanPkg = pkg.trim().replace(/["']/g, "");
          if (cleanPkg.startsWith("@hellajs/") || cleanPkg.endsWith("-plugin-hellajs")) {
            packagesWithChanges.add(cleanPkg);
          }
        }
      }
    }
  }

  return Array.from(packagesWithChanges);
}
