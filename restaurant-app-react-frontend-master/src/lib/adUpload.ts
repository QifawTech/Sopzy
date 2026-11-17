import { toast } from "sonner";
import { adApi } from "@/lib/api";
import type { AdMediaType } from "@/types";

export async function uploadAdMedia(
  file: File,
  setUploading: (on: boolean) => void,
): Promise<{ url: string; mediaType: AdMediaType } | null> {
  const mediaType: AdMediaType = file.type.startsWith("video/") ? "video" : "image";
  if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
    toast.error("Choose an image or video file");
    return null;
  }
  setUploading(true);
  try {
    const presigned = await adApi.uploadUrl(file.name, file.type);
    if (file.size > presigned.max_bytes) {
      throw new Error("File is too large. Maximum is 15MB.");
    }
    const res = await fetch(presigned.upload_url, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!res.ok) throw new Error("Upload failed. Try again.");
    return { url: presigned.public_url, mediaType };
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Upload failed. Try again.");
    return null;
  } finally {
    setUploading(false);
  }
}
