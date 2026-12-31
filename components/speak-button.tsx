"use client";
// The Speak button on a note box (owner, 2026-12-31): the tech talks instead of
// typing; what the phone heard goes into the box for the tech to read and fix
// before saving. Uses the phone's own speech-to-text (the browser's speech
// recognition: Apple's on an iPhone, Google's on Android), the same service the
// keyboard's microphone key uses. Where the browser has none, the button isn't
// shown and the tech is pointed at the keyboard's microphone key.

import { useRef, useState, useSyncExternalStore } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<Result> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionClass = new () => Recognition;

function recognitionClass(): RecognitionClass | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}
const noSubscribe = () => () => {};
const useCanSpeak = () => useSyncExternalStore(noSubscribe, () => recognitionClass() !== null, () => false);

const ERRORS: Record<string, string> = {
  "not-allowed": "OneField isn't allowed to use the microphone. Allow it in the phone's settings, or type the note.",
  "service-not-allowed": "OneField isn't allowed to use the microphone. Allow it in the phone's settings, or type the note.",
  "audio-capture": "No microphone was found. Type the note instead.",
  network: "Speaking needs signal. Type the note instead.",
  "no-speech": "Didn't hear anything. Tap Speak and try again.",
};

/** onHeard gets each finished phrase, exactly as heard. */
export function SpeakButton({ onHeard, disabled }: { onHeard: (words: string) => void; disabled?: boolean }) {
  const canSpeak = useCanSpeak();
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);

  if (!canSpeak) {
    return <p className={styles.muted}>To speak instead of typing, tap the microphone on the phone&apos;s keyboard.</p>;
  }

  function start() {
    const Rec = recognitionClass();
    if (!Rec) return;
    setProblem(null);
    setHearing("");
    const r = new Rec();
    r.lang = "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) onHeard(res[0].transcript);
        else interim += res[0].transcript;
      }
      setHearing(interim);
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      setProblem(ERRORS[e.error] ?? "Speaking stopped. Tap Speak to try again, or type the note.");
    };
    r.onend = () => {
      setListening(false);
      setHearing("");
      rec.current = null;
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setProblem("Speaking couldn't start. Tap Speak to try again, or type the note.");
    }
  }

  function stop() {
    rec.current?.stop();
  }

  return (
    <div className={styles.stack}>
      <button
        type="button"
        onClick={listening ? stop : start}
        disabled={disabled}
        className={styles.secondary}
        aria-pressed={listening}
        style={listening ? { borderColor: "var(--accent)", color: "var(--accent-dark)" } : undefined}
      >
        {listening ? "Listening… tap to stop" : "Speak"}
      </button>
      {listening && hearing && <p className={styles.muted} aria-live="polite">{hearing}</p>}
      {problem && <Flag kind="fix" role="alert">{problem}</Flag>}
    </div>
  );
}
