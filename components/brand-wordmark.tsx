// The OneField logo with the name (public/brand/onefield-wordmark.svg), in place of
// the plain "OneField" text at the top of the home and sign-in screens.
export function BrandWordmark() {
  // eslint-disable-next-line @next/next/no-img-element -- a fixed SVG from public/brand
  return <img src="/brand/onefield-wordmark.svg" alt="OneField" width={150} height={30} style={{ display: "block" }} />;
}
