import type { NextConfig } from "next";

// Every page in OneField shows one firm's data, so pages are rendered fresh on
// each request and never cached (see CLAUDE.md, Security).
const nextConfig: NextConfig = {
  // The PDF reader and the scanner (OCR) run on the server as plain Node
  // packages: they load helper files and a native drawing library at run time,
  // which bundling would break.
  serverExternalPackages: ["pdfjs-dist", "tesseract.js", "tesseract.js-core", "@napi-rs/canvas"],
  // Files those packages load at run time, which the build can't detect on
  // its own: the English language data, the scanner's engine, its worker and
  // every package the worker loads, and the PDF reader's worker. Only the
  // "read document" screen needs them. (A missing one makes the scanner crash
  // on Vercel while working fine locally, so all are listed.)
  // (The key is a pattern; "*" stands for the firm id folder, because square
  // brackets mean something else in patterns.)
  outputFileTracingIncludes: {
    "/firms/*/jobs/new/document": [
      "./node_modules/@tesseract.js-data/eng/4.0.0_best_int/**/*",
      "./node_modules/tesseract.js/src/**/*",
      "./node_modules/tesseract.js-core/**/*",
      ...[
        "bmp-js",
        "idb-keyval",
        "is-url",
        "node-fetch",
        "whatwg-url",
        "tr46",
        "webidl-conversions",
        "regenerator-runtime",
        "wasm-feature-detect",
        "zlibjs",
      ].map((pkg) => `./node_modules/${pkg}/**/*`),
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
};

export default nextConfig;
