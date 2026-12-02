import { spawn, type StdioOptions } from "node:child_process";

export interface ExecOptions {
  timeout?: number;
  stdio?: StdioOptions;
  [key: string]: unknown;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

/**
 * Run a command with captured stdio; rejects on a non-zero exit or timeout.
 * @param command Executable to spawn
 * @param args Arguments passed verbatim
 * @param options `timeout` in ms (default 120000), `stdio` (default all piped), plus any other `spawn` options
 * @returns Captured stdout, stderr, and the exit code (always 0 when resolved)
 */
export function execCommand(
  command: string,
  args: string[] = [],
  options: ExecOptions = {},
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    const {
      timeout = 120000,
      stdio = ["pipe", "pipe", "pipe"] as StdioOptions,
      ...spawnOptions
    } = options;

    const child = spawn(command, args, {
      stdio,
      ...spawnOptions,
    });

    let stdout = "",
      stderr = "",
      timer: ReturnType<typeof setTimeout>;

    if (timeout) {
      timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error(`Command timed out after ${timeout}ms: ${command} ${args.join(" ")}`));
      }, timeout);
    }

    child.stdout?.on("data", (data: string) => {
      stdout += data;
    });

    child.stderr?.on("data", (data: string) => {
      stderr += data;
    });

    child.on("close", (code: number | null) => {
      if (timer) clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr, code });
      } else {
        reject(
          new Error(
            `Command failed with code ${code}: ${command} ${args.join(" ")}\nStdout: ${stdout}\nStderr: ${stderr}`,
          ),
        );
      }
    });

    child.on("error", (error: Error) => {
      if (timer) clearTimeout(timer);
      reject(error);
    });
  });
}

/**
 * Run a command with inherited stdio (terminal passthrough); rejects on a non-zero exit.
 * @param command Executable to spawn
 * @param args Arguments passed verbatim
 * @param options Any `spawn` options beyond `stdio` (e.g. `cwd`)
 * @returns The exit code (always 0 when resolved)
 */
export function execCommandInherited(
  command: string,
  args: string[] = [],
  options: Record<string, unknown> = {},
): Promise<Pick<ExecResult, "code">> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit" as const,
      ...options,
    });

    child.on("close", (code: number | null) => {
      if (code === 0) {
        resolve({ code });
      } else {
        reject(new Error(`Command failed with exit code ${code}: ${command} ${args.join(" ")}`));
      }
    });

    child.on("error", (error: Error) => {
      reject(error);
    });
  });
}
