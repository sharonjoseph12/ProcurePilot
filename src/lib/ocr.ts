import { execFile } from "node:child_process";
import path from "node:path";

let running = false;
export async function readImage(input: Buffer, mime: string): Promise<string> {
  if (running || !input.length || !["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(mime)) return "";
  running = true;
  try {
    return await new Promise<string>((resolve) => {
      const file = path.join(/* turbopackIgnore: true */ process.cwd(), "scripts/read-image.mjs");
      const child = execFile(process.execPath, [file, mime], { timeout: 35000, killSignal: "SIGKILL" },
        (error, text) => resolve(error ? "" : text.trim()));
      child.stdin?.on("error", () => {});
      child.stdin?.end(input);
    });
  } finally { running = false; }
}
