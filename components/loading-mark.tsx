// The OneField loading spinner (public/brand/), shown beside the words of a longer
// wait (Claude drafting, reading a document, getting a PDF). On an orange button it
// uses the version drawn for orange, so the ring doesn't disappear into the button.
// It stands still when the phone's "Reduce motion" setting is on.
export function LoadingMark({ onOrange = false }: { onOrange?: boolean }) {
  const src = onOrange ? "/brand/onefield-loading-on-orange.svg" : "/brand/onefield-loading.svg";
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a fixed SVG from public/brand
    <img src={src} alt="" aria-hidden="true" width={22} height={22} style={{ display: "inline-block", verticalAlign: "middle", marginRight: 8 }} />
  );
}
