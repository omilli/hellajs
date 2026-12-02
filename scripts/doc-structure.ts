import path from "node:path";
import { logger, projectRoot } from "./utils/index.ts";
import { runDocStructureChecks } from "./doc-structure/index.ts";

/**
 * CLI entry: run the eight structure checks over the mdx corpus, print each
 * finding, exit 0 when clean and 1 otherwise.
 */
function main(): void {
  try {
    const { findings, corpusSize } = runDocStructureChecks();
    for (const f of findings) {
      logger.info(`${path.relative(projectRoot, f.file)} — ${f.message}`);
    }

    if (findings.length === 0) {
      logger.success(`Docs structure clean (${corpusSize} mdx files, 8 checks)`);
      process.exit(0);
    }
    logger.error(`${findings.length} structure finding(s)`);
    process.exit(1);
  } catch (error) {
    logger.error("Structure check failed", error as Error);
    process.exit(1);
  }
}

if (process.argv[1] === import.meta.filename) {
  main();
}
