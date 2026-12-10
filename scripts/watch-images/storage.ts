import { randomUUID } from "node:crypto";
import {
  mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, openSync, closeSync, existsSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import type { Queue } from "./model";

export const project = fileURLToPath(new URL("../../", import.meta.url));
const envFile = resolve(project, ".env");
if (existsSync(envFile)) loadEnvFile(envFile);

export const workspace = resolve(project, process.env.WATCH_IMAGE_WORKSPACE ?? ".watch-images");
export const manifestPath = resolve(project, "src/data/watch-images.json");
export const publicImages = resolve(project, "public/watch-images");
export const queuePath = resolve(workspace, "queue.json");

export function readJson<T>(path: string, fallback: T): T {
  try { return JSON.parse(readFileSync(path, "utf8")) as T; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

export function atomicWrite(path: string, content: string | Buffer) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, content);
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export function writeJson(path: string, data: unknown) {
  atomicWrite(path, JSON.stringify(data, null, 2) + "\n");
}

export const readQueue = () => readJson<Queue>(queuePath, { candidates: {}, searches: {} });

export async function locked<T>(name: string, work: () => T | Promise<T>): Promise<T> {
  mkdirSync(workspace, { recursive: true });
  const path = resolve(workspace, `${name}.lock`);
  let fd: number;
  try { fd = openSync(path, "wx"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const owner = Number(readFileSync(path, "utf8"));
    if (owner > 0) {
      try { process.kill(owner, 0); }
      catch (probe) {
        if ((probe as NodeJS.ErrnoException).code === "ESRCH") {
          throw new Error(`A previous image operation stopped. Remove ${path} to resume.`);
        }
      }
    }
    throw new Error(`Another image operation holds ${path}. Retry when it finishes.`);
  }
  try {
    writeFileSync(fd, String(process.pid));
    return await work();
  } finally {
    closeSync(fd);
    rmSync(path, { force: true });
  }
}

export async function updateQueue<T>(change: (queue: Queue) => T): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await locked("queue", () => {
        const queue = readQueue();
        const result = change(queue);
        writeJson(queuePath, queue);
        return result;
      });
    } catch (error) {
      if (attempt >= 25 || !(error instanceof Error) || !error.message.startsWith("Another image operation")) throw error;
      await delay(80);
    }
  }
}
