// The small parts of pdfmake and fontkit OneField uses (neither ships its own types).
declare module "pdfmake" {
  type OutputDocument = { getBuffer(): Promise<Buffer> };
  const pdfmake: {
    sharedVirtualfs: { writeFileSync(name: string, data: Buffer): void; existsSync(name: string): boolean };
    setUrlAccessPolicy(cb: (url: string) => boolean): void;
    setLocalAccessPolicy(cb: (path: string) => boolean): void;
    setFonts(fonts: Record<string, { normal: string; bold: string; italics: string; bolditalics: string }>): void;
    createPdf(doc: object): OutputDocument;
  };
  export = pdfmake;
}

declare module "fontkit" {
  export function create(data: Buffer): { hasGlyphForCodePoint(codePoint: number): boolean };
}
