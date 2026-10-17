import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { CommandRunner } from "./FakeCommandRunner.js";

const executeFile = promisify(execFile);

export class NodeCommandRunner implements CommandRunner {
  public async execute(command: string, args: readonly string[]): Promise<string> {
    const { stdout } = await executeFile(command, args, {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout;
  }
}
