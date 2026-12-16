// Run OCR in a short-lived process so the app can bound time and memory.
import tesseract from "tesseract.js";
import data from "@tesseract.js-data/eng";
import { execFileSync } from "node:child_process";
import { buffer } from "node:stream/consumers";
import sharp from "sharp";
const { createWorker, PSM } = tesseract;
const { langPath } = data;
async function read() {
  const input = await buffer(process.stdin);
  const image = process.argv[2] === "application/pdf"
    ? execFileSync("pdftoppm", ["-singlefile", "-scale-to", "2200", "-png", "-"],
        { input, timeout: 10000, maxBuffer: 20000000 })
    : await sharp(input, { limitInputPixels: 24000000 }).rotate()
        .resize(2200, 2200, { fit: "inside", withoutEnlargement: true }).flatten({background:"white"}).png().toBuffer();
  const worker = await createWorker("eng", 1, { langPath, cacheMethod: "none", gzip: true });
  try {
    await worker.setParameters({tessedit_pageseg_mode: PSM.SINGLE_BLOCK});
    const { data } = await worker.recognize(image);
    console.log(data.text.trim().slice(0, 16000));
  } finally { await worker.terminate(); }
}
read().catch(() => { process.exitCode = 1; });
