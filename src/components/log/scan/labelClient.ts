"use client";

// Client side of /api/foods/label: availability (hidden when the server has
// no key), downscaling the photo before upload, and sending it.

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/fetch-json";
import type { LabelReading } from "@/lib/food/label";

export function useLabelReader() {
  return useQuery({
    queryKey: ["label-reader"],
    queryFn: () => api<{ enabled: boolean; remaining: number; limit: number }>("/api/foods/label"),
    staleTime: 60_000,
  });
}

const MAX_EDGE = 1600;

/**
 * Downscale to ≤ 1600 px on the long edge as JPEG: plenty for small print,
 * and well under the 4 MB limit. Also turns iPhone HEIC into JPEG. Falls back
 * to the original file if the browser can't decode it.
 */
export async function resizeForUpload(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return blob ?? file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readLabelPhoto(file: File): Promise<{ reading: LabelReading; remaining: number }> {
  const form = new FormData();
  form.set("image", await resizeForUpload(file), "label.jpg");
  return api<{ reading: LabelReading; remaining: number }>("/api/foods/label", { method: "POST", body: form });
}
