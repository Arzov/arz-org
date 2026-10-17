export interface CommandRunner {
  execute(command: string, args: readonly string[]): Promise<string>;
}

export interface CommandCall {
  command: string;
  args: readonly string[];
}

export class FakeCommandRunner implements CommandRunner {
  public readonly calls: CommandCall[] = [];

  public constructor(private readonly response: string) {}

  public async execute(command: string, args: readonly string[]): Promise<string> {
    this.calls.push({ command, args });
    return this.response;
  }
}
