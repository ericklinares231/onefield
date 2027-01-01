"use client";
// The Speak button on a note box (owner, 2026-12-31): the tech talks instead of
// typing; what the phone heard goes into the box for the tech to read and fix
// before saving. Uses the phone's own speech-to-text (the browser's speech
// recognition: Apple's on an iPhone, Google's on Android), the same service the
// keyboard's microphone key uses. Where the browser has none, the button isn't
// shown and the tech is pointed at the keyboard's microphone key.
// One phrase per tap (it stops by itself after a pause), so a phone that sends a
// finished phrase twice can't write it twice. The form won't save while the
// microphone is on, and leaving the screen turns it off.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Flag } from "@/components/flag";
import styles from "@/components/ui.module.css";

type Result = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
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

function silence(r: Recognition) {
  r.onresult = null;
  r.onerror = null;
  r.onend = null;
  r.abort();
}

type Props = {
  /** Gets the finished phrase, exactly as heard. */
  onHeard: (words: string) => void;
  /** Tells the form when the microphone is on (it doesn't save while it is). */
  onListening: (on: boolean) => void;
  disabled?: boolean;
};

export function SpeakButton({ onHeard, onListening, disabled }: Props) {
  const canSpeak = useCanSpeak();
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const report = useRef(onListening);
  useEffect(() => {
    report.current = onListening;
  });

  // Leaving the screen: the microphone goes off and nothing more is added. (The form
  // doesn't save while the microphone is on, so it's never on during a save.)
  useEffect(
    () => () => {
      if (rec.current) silence(rec.current);
      rec.current = null;
    },
    [],
  );

  if (!canSpeak) {
    return <p className={styles.muted}>To speak instead of typing, tap the microphone on the phone&apos;s keyboard.</p>;
  }

  function start() {
    const Rec = recognitionClass();
    if (!Rec || rec.current || disabled) return; // a second tap (gloves) doesn't start a second microphone
    setProblem(null);
    setHearing("");
    const r = new Rec();
    r.lang = "en-US";
    r.continuous = false;
    r.interimResults = true;
    let added = false;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          if (!added) onHeard(res[0].transcript);
          added = true;
        } else interim += res[0].transcript;
      }
      setHearing(interim);
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      setProblem(ERRORS[e.error] ?? "Speaking stopped. Tap Speak to try again, or type the note.");
    };
    r.onend = () => {
      if (rec.current === r) rec.current = null;
      setListening(false);
      setHearing("");
      report.current(false);
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
      report.current(true);
    } catch {
      rec.current = null;
      setProblem("Speaking couldn't start. Tap Speak to try again, or type the note.");
    }
  }

  return (
    <div className={styles.stack}>
      <button
        type="button"
        onClick={listening ? () => rec.current?.stop() : start}
        disabled={disabled}
        className={styles.secondary}
        aria-pressed={listening}
        style={listening ? { borderColor: "var(--accent)", color: "var(--accent-dark)" } : undefined}
      >
        {listening ? "Listening… tap to stop" : "Speak"}
      </button>
      {listening && hearing && (
        <p className={styles.muted} aria-live="polite">
          {hearing}
        </p>
      )}
      {problem && (
        <Flag kind="fix" role="alert">
          {problem}
        </Flag>
      )}
    </div>
  );
}
