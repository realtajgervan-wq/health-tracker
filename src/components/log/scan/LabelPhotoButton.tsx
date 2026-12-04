"use client";

// "Take a photo of the label": a real file input (camera on phones) styled
// as a button, so the tap itself opens the camera, as iOS requires.

import { useId, type ReactNode } from "react";
import { Camera } from "lucide-react";

export function LabelPhotoButton({
  onPick,
  children,
  variant = "primary",
  className = "",
}: {
  onPick: (file: File) => void;
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const id = useId();
  const look =
    variant === "primary"
      ? "bg-accent text-bg shadow-[0_8px_24px_-10px_rgb(154_219_228/0.55)] hover:bg-accent-press"
      : "border border-line bg-surface-raised text-text hover:border-white/15";
  return (
    <label
      htmlFor={id}
      className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control px-5 text-sm font-medium transition-[transform,background-color] duration-[var(--dur-micro)] active:scale-[0.98] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${look} ${className}`}
    >
      <Camera aria-hidden size={18} strokeWidth={1.75} />
      {children}
      <input
        id={id}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
    </label>
  );
}
