// Просмотр PDF внутри миниапа: рабочие файлы pdf.js должны лежать рядом с приложением и совпадать с ним по версии
import fs from "node:fs";
const from = "node_modules/pdfjs-dist/", to = "public/pdfjs/";
fs.rmSync(to, { recursive: true, force: true });
fs.mkdirSync(to, { recursive: true });
fs.copyFileSync(from + "legacy/build/pdf.worker.min.mjs", to + "pdf.worker.min.mjs");
for (const d of ["cmaps", "standard_fonts", "wasm", "iccs"]) fs.cpSync(from + d, to + d, { recursive: true });
