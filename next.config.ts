import type { NextConfig } from "next";

// Every page in OneField shows one firm's data, so pages are rendered fresh on
// each request and never cached (see CLAUDE.md, Security).
const nextConfig: NextConfig = {
  // The PDF reader and the scanner (OCR) run on the server as plain Node
  // packages: they load helper files and a native drawing library at run time,
  // which bundling would break.
  // The PDF writer (pdfmake, with pdfkit and fontkit) also reads its font files at run time.
  serverExternalPackages: ["pdfjs-dist", "tesseract.js", "tesseract.js-core", "@napi-rs/canvas", "pdfmake", "fontkit"],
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
    // The visit paperwork PDF: the font it prints with, and pdfkit's built-in font data.
    "/firms/*/jobs/*/visits/*/daily-log": ["./node_modules/pdfmake/fonts/Roboto/*.ttf", "./node_modules/pdfkit/js/data/**/*"],
    "/firms/*/jobs/*/report/file": ["./node_modules/pdfmake/fonts/Roboto/*.ttf", "./node_modules/pdfkit/js/data/**/*"],
  },
  // Security headers on every response (security review, 2027-01-01). The app can't be
  // put in a frame (so a Sign or Authorize button can't be clickjacked), the browser
  // doesn't guess a file's type, referrers don't leak firm ids to other sites, and the
  // browser is told never to ask for location (OneField never uses it). HSTS comes from
  // Vercel. A full script CSP needs per-request nonces (Next renders inline scripts) and
  // is left for later; frame-ancestors is the clickjacking fix and needs no nonce.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
