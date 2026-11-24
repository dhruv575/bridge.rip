import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { prepareSignalStorage } from "./signal-storage.ts";

export interface SignalPort {
  call(
    user: string,
    method: string,
    params?: Record<string, unknown>,
    timeout?: number,
  ): Promise<any>;
  close(): void;
  stop?(user: string): void;
}
export class Signal implements SignalPort {
  workers = new Map<
    string,
    {
      child: ChildProcessWithoutNullStreams;
      pending: Map<
        string,
        {
          resolve: (v: any) => void;
          reject: (e: Error) => void;
          timer: NodeJS.Timeout;
        }
      >;
    }
  >();
  constructor(
    private dir: string,
    private onEvent: (user: string, event: any) => void,
  ) {}
  worker(user: string) {
    const existing = this.workers.get(user);
    if (existing) return existing;
    if (this.workers.size >= Number(process.env.MAX_SIGNAL_WORKERS ?? 24))
      throw new Error("Signal connection capacity reached");
    const dir = resolve(this.dir, "signal", user);
    mkdirSync(dir, { recursive: true });
    const temp = prepareSignalStorage(dir,user);
    const args = [
      "--scrub-log",
      "--disable-send-log",
      "--config",
      dir,
      "jsonRpc",
      "--ignore-stickers",
      "--ignore-stories",
    ];
    const executable = process.env.SIGNAL_CLI_CLASSPATH
      ? process.env.JAVA_BIN || "java"
      : process.env.SIGNAL_CLI_BIN || "signal-cli";
    const prefix = process.env.SIGNAL_CLI_CLASSPATH
      ? ["-cp", process.env.SIGNAL_CLI_CLASSPATH, "org.asamk.signal.Main"]
      : [];
    const child = spawn(executable, [...prefix, ...args], {
      env: {...process.env, JAVA_TOOL_OPTIONS: `${process.env.JAVA_TOOL_OPTIONS??""} -Djava.io.tmpdir=${temp} -XX:-HeapDumpOnOutOfMemoryError -XX:ErrorFile=/dev/null`},
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const worker = {
      child,
      pending: new Map<
        string,
        {
          resolve: (v: any) => void;
          reject: (e: Error) => void;
          timer: NodeJS.Timeout;
        }
      >(),
    };
    this.workers.set(user, worker);
    // Signal stderr can contain private metadata. Never forward it to application logs.
    child.stderr.on("data", () => {});
    child.stdin.on("error", () => {});
    createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const message = JSON.parse(line);
        if (message.id && worker.pending.has(String(message.id))) {
          const p = worker.pending.get(String(message.id))!;
          clearTimeout(p.timer);
          worker.pending.delete(String(message.id));
          message.error
            ? p.reject(
                new Error(
                  "Signal rejected the operation. Check the linked device and retry only after checking delivery.",
                ),
              )
            : p.resolve(message.result);
        } else if (message.method === "receive")
          this.onEvent(user, message.params?.result ?? message.params);
      } catch {
        /* Non-JSON startup output is never persisted. */
      }
    });
    const stop = () => {
      for (const p of worker.pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error("Signal worker unavailable."));
      }
      worker.pending.clear();
      if (this.workers.get(user) === worker) this.workers.delete(user);
    };
    child.on("error", stop);
    child.on("exit", stop);
    return worker;
  }
  call(
    user: string,
    method: string,
    params: Record<string, unknown> = {},
    timeout = 45000,
  ): Promise<any> {
    const worker = this.worker(user);
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        worker.pending.delete(id);
        reject(
          new Error("Signal response timed out. Delivery may be unconfirmed."),
        );
      }, timeout);
      worker.pending.set(id, { resolve, reject, timer });
      worker.child.stdin.write(
        JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n",
        (error) => {
          if (error) {
            clearTimeout(timer);
            worker.pending.delete(id);
            reject(new Error("Signal worker unavailable."));
          }
        },
      );
    });
  }
  stop(user: string) {
    this.workers.get(user)?.child.kill();
  }
  close() {
    for (const worker of this.workers.values()) worker.child.kill();
  }
}
