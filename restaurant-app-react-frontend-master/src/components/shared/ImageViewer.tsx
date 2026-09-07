import { useState } from "react";
import { ArrowLeft, CheckCircle, XCircle, Loader2, ZoomIn, ZoomOut, RotateCcw, X } from "lucide-react";

interface ImageViewerProps {
  src: string;
  alt: string;
  onClose: () => void;
}

export function ImageViewer({ src, alt, onClose }: ImageViewerProps) {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);

  const zoomIn = () => setScale((s) => Math.min(s + 0.25, 4));
  const zoomOut = () => setScale((s) => Math.max(s - 0.25, 0.5));
  const reset = () => {
    setScale(1);
    setRotation(0);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
      onClick={onClose}
    >
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        <button
          onClick={(e) => {
            e.stopPropagation();
            zoomOut();
          }}
          className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          title="Zoom out"
        >
          <ZoomOut size={20} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            zoomIn();
          }}
          className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          title="Zoom in"
        >
          <ZoomIn size={20} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setRotation((r) => (r + 90) % 360);
          }}
          className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          title="Rotate"
        >
          <RotateCcw size={20} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            reset();
          }}
          className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-sm rounded-lg transition-colors"
        >
          Reset
        </button>
        <button
          onClick={onClose}
          className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          title="Close"
        >
          <X size={20} />
        </button>
      </div>

      <div
        className="overflow-auto max-w-full max-h-full p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt={alt}
          className="transition-transform duration-200 select-none"
          style={{
            transform: `scale(${scale}) rotate(${rotation}deg)`,
            maxWidth: "90vw",
            maxHeight: "85vh",
            objectFit: "contain",
          }}
          draggable={false}
        />
      </div>
    </div>
  );
}
