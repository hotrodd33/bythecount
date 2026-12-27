"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

export type MicState = "off" | "listening" | "blocked" | "unsupported";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: RecognitionError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>;
}

interface RecognitionError {
  error: string;
}

type RecognitionCtor = new () => Recognition;

function micAvailable(): boolean {
  return recognitionCtor() !== null;
}

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

export function speak(text: string, enabled: boolean): void {
  if (!enabled || typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.96;
  window.speechSynthesis.speak(utterance);
}

function subscribeNothing(): () => void {
  return () => undefined;
}

export function useVoice(onFinal: (transcript: string) => void) {
  const [mic, setMic] = useState<MicState>("off");
  const [heard, setHeard] = useState("");
  const [interim, setInterim] = useState("");
  const available = useSyncExternalStore(subscribeNothing, micAvailable, () => true);
  const onFinalRef = useRef(onFinal);
  const armed = useRef(false);
  const recognition = useRef<Recognition | null>(null);
  const shown: MicState = mic === "listening" || mic === "blocked" ? mic : available ? mic : "unsupported";

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    return () => {
      armed.current = false;
      recognition.current?.abort();
    };
  }, []);

  function stop() {
    armed.current = false;
    recognition.current?.stop();
    setMic((current) => (current === "unsupported" || current === "blocked" ? current : "off"));
  }

  function start() {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMic("unsupported");
      return;
    }
    if (!recognition.current) {
      const next = new Ctor();
      next.lang = "en-US";
      next.continuous = true;
      next.interimResults = true;
      next.onresult = (event) => {
        let finalText = "";
        let interimText = "";
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const text = result?.[0]?.transcript ?? "";
          if (result?.isFinal) finalText += text;
          else interimText += text;
        }
        if (interimText) setInterim(interimText);
        if (finalText.trim()) {
          setHeard(finalText.trim());
          setInterim("");
          onFinalRef.current(finalText);
        }
      };
      next.onerror = (event) => {
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          armed.current = false;
          setMic("blocked");
        }
      };
      next.onend = () => {
        if (!armed.current) {
          setMic((current) => (current === "blocked" || current === "unsupported" ? current : "off"));
          return;
        }
        try {
          next.start();
        } catch {
          armed.current = false;
          setMic("off");
        }
      };
      recognition.current = next;
    }
    armed.current = true;
    setMic("listening");
    try {
      recognition.current.start();
    } catch {
      // start() throws if the session is already running after a quick toggle.
    }
  }

  function toggle() {
    if (shown === "listening") stop();
    else start();
  }

  return { mic: shown, heard, interim, toggle };
}
