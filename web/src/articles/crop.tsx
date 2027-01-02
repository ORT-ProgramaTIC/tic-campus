import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Cropper, { type Area } from "react-easy-crop";
import { PRIMARY, SECONDARY } from "../activities/ui.ts";

/** Nothing shows one bigger than 128px, so this is sharp on any screen. */
const LARGEST = 800;

async function cut(url: string, file: File, area: Area): Promise<File> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, LARGEST / Math.max(area.width, area.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.width * scale);
  canvas.height = Math.round(area.height * scale);
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  // See-through where it was, and a tenth of a PNG.
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, type, 0.9),
  );
  if (!blob) throw new Error("The canvas gave no image");
  const name = file.name.replace(/\.[^.]*$/, "");
  // A browser that does not write WebP gives a PNG.
  return new File([blob], `${name}.${blob.type.replace("image/", "")}`, {
    type: blob.type,
  });
}

/** Which part of a picture to keep, in the shape it is shown in. */
export function CropDialog({
  file,
  aspect,
  onCrop,
  onClose,
}: {
  file: File;
  aspect: number;
  onCrop: (file: File) => void;
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string>();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);

  // Out of the form it is opened from, which Enter would send.
  return createPortal(
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      aria-label="Recortar imagen"
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-3xl border border-line bg-card p-6 text-ink backdrop:bg-ink/40"
    >
      <p className="font-semibold">Recortar imagen</p>
      {failed ? (
        <p role="alert" className="mt-4 text-sm text-red-600">
          No se pudo abrir la imagen.
        </p>
      ) : (
        <>
          <div className="relative mt-4 h-[min(24rem,50dvh)] overflow-hidden rounded-2xl bg-onyx">
            {url && (
              <Cropper
                image={url}
                aspect={aspect}
                crop={crop}
                zoom={zoom}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropAreaChange={(_, pixels) => setArea(pixels)}
                mediaProps={{ onError: () => setFailed(true) }}
              />
            )}
          </div>
          <input
            type="range"
            aria-label="Zoom"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            className="mt-4 w-full accent-lilac-500"
          />
        </>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <button type="button" onClick={onClose} className={SECONDARY}>
          Cancelar
        </button>
        {!failed && (
          <button
            type="button"
            disabled={!area}
            onClick={() =>
              void cut(url!, file, area!).then(onCrop, () => setFailed(true))
            }
            className={PRIMARY}
          >
            Recortar
          </button>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
