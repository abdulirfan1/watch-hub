import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyReference({ reference }: { reference: string }) {
  const [feedback, setFeedback] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (feedback === "idle") return;
    const timeout = window.setTimeout(() => setFeedback("idle"), 2200);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(reference);
      setFeedback("copied");
    } catch {
      setFeedback("error");
    }
  }

  return (
    <>
      <button type="button" className="copy-reference" onClick={copy} aria-label="Copy reference number">
        {feedback === "copied" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        <span>{feedback === "copied" ? "Copied" : "Copy"}</span>
      </button>
      <span className="sr-only" role="status">{feedback === "copied" ? "Reference number copied." : ""}</span>
      {feedback === "error" && <p className="copy-error" role="status">Clipboard unavailable. Select the reference number to copy it.</p>}
    </>
  );
}
