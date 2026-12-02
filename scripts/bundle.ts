import fsStat from "node:fs";
import { logger, projectRoot, packagesDir, parseArgs } from "./utils/index.ts";
import { derivePackageGraph } from "./bundle/config.ts";
import {
  buildPackageEntry,
  buildAllPackagesFromOrder,
  reportSummary,
  reportSingleResult,
} from "./bundle/orchestrate.ts";

const PACKAGE_GRAPH = derivePackageGraph();
const { positionals, flags } = parseArgs(process.argv.slice(2));
const packageName = positionals[0];
const buildAll = !packageName;
const bundleMode = flags.includes("--size-mode") ? "size" : "dev";
const shouldClean = flags.includes("--clean");

/**
 * CLI entry: build the named package, or every package in dependency order
 * when no name is given, then report and exit.
 */
async function main(): Promise<void> {
  try {
    if (buildAll) {
      if (!fsStat.existsSync(packagesDir)) {
        throw new Error("Packages directory not found");
      }
      const { results, summary } = await buildAllPackagesFromOrder(
        PACKAGE_GRAPH.buildOrder,
        bundleMode,
        shouldClean,
      );
      const code = reportSummary(results, summary);
      if (code !== 0) process.exit(code);
    } else if (packageName) {
      const result = await buildPackageEntry(packageName, projectRoot, bundleMode, shouldClean);
      const code = reportSingleResult(packageName, result);
      if (code !== 0) process.exit(code);
    }
  } catch (error) {
    logger.error(`Build system failed: ${(error as Error).message}`);
    process.exit(1);
  }
}

if (process.argv[1] === import.meta.filename) {
  main().catch((error: Error) => {
    logger.error("Fatal error:", error);
    process.exit(1);
  });
}
