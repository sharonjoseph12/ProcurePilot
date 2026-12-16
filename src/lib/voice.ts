import { execFile } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

const folder = join(/* turbopackIgnore: true */ process.cwd(), ".local-ai");
const binary = join(folder, "whisper-build/bin/whisper-cli");
const model = join(folder, "whisper.bin");

export function voiceInstalled() {
  return existsSync(binary) && statSync(model, { throwIfNoEntry: false })?.size === 487601967;
}

function pipeFile(program: string, args: string[], audio: Buffer, timeout: number) {
  return new Promise<Buffer>((resolve, reject) => {
    const child = execFile(program, args, {
      encoding: "buffer", timeout, maxBuffer: 4_000_000, killSignal: "SIGKILL",
    }, (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin?.on("error", reject);
    child.stdin?.end(audio);
  });
}

let busy = false;
export async function transcribe(audio: Buffer, language: string, translate: boolean) {
  if (!["auto", "en", "ml", "hi", "ta"].includes(language) || !audio.length || audio.length > 6000000) {
    throw new Error("Choose a supported language and a recording up to 6 MB.");
  }
  if (!voiceInstalled()) throw new Error("Install the voice model with pnpm voice:setup.");
  if (busy) throw new Error("Voice transcription is busy. Try again shortly.");
  busy = true;
  try {
    const wav = await pipeFile("ffmpeg", [
      "-v", "error", "-protocol_whitelist", "pipe", "-format_whitelist", "ogg,wav,mp3,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,flac,aac",
      "-i", "pipe:0", "-vn", "-t", "91", "-ac", "1", "-ar", "16000", "-fflags", "+bitexact", "-f", "wav", "pipe:1",
    ], audio, 12000);
    if (wav.length > 90 * 32000 + 128) throw new Error("Recording exceeds 90 seconds.");
    // Streaming ffmpeg cannot seek to finalize the RIFF and data chunk lengths.
    if (wav.toString("ascii", 36, 40) !== "data") throw new Error("Invalid WAV header");
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.writeUInt32LE(wav.length - 44, 40);
    const text = await pipeFile(binary, ["-m", model, "-t", "4", "-l", language,
      "-nt", "-np", "-of", "transcript", "-bs", "1", ...(translate ? ["-tr"] : []), "-"], wav, 120000);
    return text.toString().trim();
  } finally {
    busy = false;
  }
}
