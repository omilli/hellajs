import path from "node:path";
import { getPackagePaths, pluginsDir } from "./paths.ts";
import { fileExistsSync, readJson } from "./fs.ts";

export interface PackageInfo {
  name: string;
  fullName: string;
  version: string;
  dir: string;
  entryPoint: string;
  tsconfigPath: string;
  distDir: string;
  cacheDir: string;
  peerDeps: string[];
  packageJson: Record<string, unknown>;
}

/**
 * Load the paths and metadata of one package from its `package.json`.
 * @param packageName Bare directory name under `packages/`
 * @param validate Throw when the directory, package.json, entry point, or tsconfig is missing (default `true`)
 */
export async function getPackageInfo(packageName: string, validate = true): Promise<PackageInfo> {
  const paths = getPackagePaths(packageName);

  if (validate) {
    const validations: { path: string; name: string }[] = [
      { path: paths.packageDir, name: "package directory" },
      { path: paths.packageJsonPath, name: "package.json" },
      { path: paths.entryPoint, name: "entry point" },
      { path: paths.tsconfigPath, name: "tsconfig.json" },
    ];

    for (const { path: filePath, name } of validations) {
      if (!fileExistsSync(filePath)) {
        throw new Error(`${name} not found: ${filePath}`);
      }
    }
  }

  const packageJson = await readJson<Record<string, unknown>>(paths.packageJsonPath);
  const peerDeps = Object.keys((packageJson.peerDependencies as Record<string, string>) || {});

  return {
    name: packageName,
    fullName: packageJson.name as string,
    version: packageJson.version as string,
    dir: paths.packageDir,
    entryPoint: paths.entryPoint,
    tsconfigPath: paths.tsconfigPath,
    distDir: paths.distDir,
    cacheDir: paths.cacheDir,
    peerDeps,
    packageJson,
  };
}

/** Whether `packages/<packageName>/` exists and holds a `package.json`. */
export function isValidPackage(packageName: string): boolean {
  const { packageDir, packageJsonPath } = getPackagePaths(packageName);
  return fileExistsSync(packageDir) && fileExistsSync(packageJsonPath);
}

/**
 * Whether `plugins/<pluginName>/` is a workspace (directory + package.json).
 * The plugin-scope counterpart of `isValidPackage`.
 *
 * @param pluginName Bare plugin directory name (e.g. `compiler`).
 * @returns True when the plugin workspace exists.
 */
export function isValidPlugin(pluginName: string): boolean {
  const pluginDir = path.join(pluginsDir, pluginName);
  return fileExistsSync(pluginDir) && fileExistsSync(path.join(pluginDir, "package.json"));
}
