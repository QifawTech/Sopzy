import { toast } from "sonner";
import { uploadApi } from "@/lib/api";

const MAX_SIDE = 1024;

// Downscale phone photos before upload. Small PNGs (logos) go as-is.
async function prepareFile(file: File): Promise<{ blob: Blob; filename: string; contentType: string }> {
  if (file.type === "image/png" && file.size <= 1024 * 1024) {
    return { blob: file, filename: file.name, contentType: "image/png" };
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image processing not supported");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("Image processing failed");
  const base = file.name.replace(/\.[^.]+$/, "") || "photo";
  return { blob, filename: `${base}.jpg`, contentType: "image/jpeg" };
}

// Uploads to S3, returns the public URL. DB stores URLs only, never base64.
// Signup has no login yet: falls back to the public mini-link on 401.
export async function uploadImageFile(file: File): Promise<string> {
  const { blob, filename, contentType } = await prepareFile(file);
  let presigned;
  try {
    presigned = await uploadApi.presign(filename, contentType);
  } catch (err) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status !== 401) throw err;
    presigned = await uploadApi.presignPublic(filename, contentType);
  }
  if (blob.size > presigned.max_bytes) {
    throw new Error("Photo too large even after shrinking. Pick a smaller one.");
  }
  const res = await fetch(presigned.upload_url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob,
  });
  if (!res.ok) throw new Error("Photo upload failed. Try again.");
  return presigned.public_url;
}

// Drop-in for file inputs: uploads with toast errors. Returns URL or null.
export async function handleImageUpload(
  file: File | undefined,
  setUploading: (on: boolean) => void
): Promise<string | null> {
  if (!file) return null;
  setUploading(true);
  try {
    return await uploadImageFile(file);
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Photo upload failed");
    return null;
  } finally {
    setUploading(false);
  }
}
