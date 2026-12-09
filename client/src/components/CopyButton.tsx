import { useEffect, useState } from "react";

async function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for non-secure contexts (e.g. app opened via a LAN IP over http).
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

interface Props {
  text: string;
  className?: string;
  label?: string;
}

function CopyButton({ text, className = "", label = "Copy" }: Props) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const handleClick = async () => {
    try {
      await copyText(text);
      setState("copied");
    } catch {
      setState("error");
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-live="polite"
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
        state === "copied"
          ? "bg-emerald-600 text-white"
          : "bg-indigo-600 text-white hover:bg-indigo-500"
      } ${className}`}
    >
      {state === "copied" ? "Copied!" : state === "error" ? "Copy failed" : label}
    </button>
  );
}

export default CopyButton;
