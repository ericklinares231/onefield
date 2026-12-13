"use client";
// Set up the signature a reviewer or admin signs reports with: draw it with a
// finger, or type your name and the app writes it in cursive. Saved once and
// reused with one tap; saving again replaces it for future sign-offs (signed
// reports keep the one they were signed with).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BottomBar } from "@/components/field-page";
import { ChoiceButtons } from "@/components/choice-buttons";
import { FixProblem, useProblem } from "@/components/fix-problem";
import styles from "@/components/ui.module.css";
import { saveMySignature } from "./actions";

const W = 900;
const H = 300;
const CURSIVE = "'Snell Roundhand', 'Apple Chancery', 'Segoe Script', 'Brush Script MT', 'Dancing Script', cursive";

export function SignatureForm(props: { name: string | null; backHref: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<"drawn" | "typed">(props.name ? "typed" : "drawn");
  const [typed, setTyped] = useState(props.name ?? "");
  const [drew, setDrew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useProblem();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ x: number; y: number } | null>(null);

  const ctx = () => canvas.current?.getContext("2d") ?? null;
  const clear = () => {
    const c = ctx();
    if (!c) return;
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, W, H);
    setDrew(false);
  };

  // A blank box when switching to Draw; the name in cursive when typing.
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, W, H);
    if (method !== "typed") return;
    c.fillStyle = "#0b2545";
    let size = 120;
    c.font = `${size}px ${CURSIVE}`;
    while (size > 40 && c.measureText(typed).width > W - 60) c.font = `${(size -= 8)}px ${CURSIVE}`;
    c.textBaseline = "middle";
    c.fillText(typed, 30, H / 2);
  }, [method, typed]);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (method !== "drawn") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = at(e);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = ctx();
    if (!c || !drawing.current) return;
    const p = at(e);
    c.strokeStyle = "#0b2545";
    c.lineWidth = 6;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(drawing.current.x, drawing.current.y);
    c.lineTo(p.x, p.y);
    c.stroke();
    drawing.current = p;
    setDrew(true);
  };

  async function save() {
    setProblem(null);
    if (method === "typed" && !typed.trim()) return setProblem("Type your name.");
    if (method === "drawn" && !drew) return setProblem("Draw your signature in the box.");
    setBusy(true);
    try {
      const r = await saveMySignature({ png: canvas.current!.toDataURL("image/png"), method, typedName: method === "typed" ? typed.trim() : null });
      if (!r.ok) return setProblem(r.message);
      router.push(props.backHref);
      router.refresh();
    } catch {
      setProblem("Not saved. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ChoiceButtons
        fill
        label="How to sign"
        options={[
          { value: "typed", text: "Type my name" },
          { value: "drawn", text: "Draw it" },
        ]}
        value={method}
        onChange={(m) => {
          setMethod(m);
          setDrew(false);
        }}
        disabled={busy}
      />
      {method === "typed" && (
        <div className={styles.field}>
          <label htmlFor="sigName" className={styles.label}>
            Your name
          </label>
          <input id="sigName" value={typed} maxLength={120} onChange={(e) => setTyped(e.target.value)} disabled={busy} className={styles.input} placeholder="e.g. Erick Linares" />
        </div>
      )}
      <p className={styles.muted} style={{ margin: 0 }}>
        {method === "typed" ? "Written in cursive:" : "Sign in the box with your finger:"}
      </p>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={() => (drawing.current = null)}
        onPointerCancel={() => (drawing.current = null)}
        aria-label={method === "typed" ? "Your name in cursive" : "Signature box: draw with your finger"}
        style={{ width: "100%", aspectRatio: `${W} / ${H}`, background: "#fff", border: "1px solid var(--line)", borderRadius: 12, touchAction: "none" }}
      />
      {method === "drawn" && (
        <button type="button" onClick={clear} disabled={busy} className={styles.secondary}>
          Clear
        </button>
      )}
      <FixProblem problem={problem} />
      <BottomBar>
        <button type="button" onClick={() => void save()} disabled={busy} className={styles.primary}>
          {busy ? "Saving…" : "Save my signature"}
        </button>
      </BottomBar>
    </>
  );
}
