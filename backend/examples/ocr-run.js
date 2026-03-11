import { spawn } from "node:child_process";

export const runOcr = (inPdf, outPdf) =>
  new Promise((resolve, reject) => {
    const p = spawn("ocrmypdf", ["--skip-text", inPdf, outPdf]);
    p.on("exit", (code) => {
      if (code) reject(new Error(`ocr ${code}`));
      else resolve();
    });
  });
