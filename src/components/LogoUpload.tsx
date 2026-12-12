"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ImageUp } from "lucide-react";
import { uploadClubLogo } from "@/app/actions";

/** Resizes the image to 512px JPEG in the browser, then the server safety-checks and stores it. */
export default function LogoUpload({ clubId, current }: { clubId: string; current: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick(file: File) {
    setBusy(true);
    setError(null);
    try {
      const img = await createImageBitmap(file);
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      canvas.getContext("2d")!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 512, 512);
      const b64 = canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
      const res = await uploadClubLogo(clubId, b64);
      if (res.error) setError(res.error);
      else router.refresh();
    } catch {
      setError("That image couldn't be read. Try a PNG or JPG.");
    }
    setBusy(false);
  }
  return (
    <div className="panel flex items-center gap-4 p-4">
      {current ? <img src={current} alt="Club logo" className="h-16 w-16 rounded-xl object-cover" /> : <span className="grid h-16 w-16 place-items-center rounded-xl bg-field text-ink-soft"><ImageUp size={24} /></span>}
      <div className="space-y-1">
        <label className="btn-ghost cursor-pointer">
          {busy ? "Checking and uploading…" : current ? "Change logo" : "Upload logo"}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
        </label>
        <p className="text-xs text-ink-soft">Square works best. Every logo gets a quick safety check.</p>
        {error && <p className="text-sm text-red">{error}</p>}
      </div>
    </div>
  );
}
