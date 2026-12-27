"use client";

import { useMlbLivePhotos, writeMlbLivePhotos } from "@/lib/photos/preference";

export function MlbPhotosToggle() {
  const enabled = useMlbLivePhotos();
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm font-bold">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(event) => writeMlbLivePhotos(event.target.checked)}
      />
      MLB live photos
    </label>
  );
}
