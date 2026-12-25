// The OneField loading spinner (public/brand/onefield-loading.svg), shown beside the
// words of a longer wait (Claude drafting, reading a document, getting a PDF).
// It stands still when the phone's "Reduce motion" setting is on.
export function LoadingMark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a fixed SVG from public/brand
    <img src="/brand/onefield-loading.svg" alt="" aria-hidden="true" width={22} height={22} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 8 }} />
  );
}
