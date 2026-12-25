"use client";

import { useState } from "react";
import { Mark } from "./Ring";

// Обложка поста; если картинки нет — рисуем фирменную: сетка из точек, синее свечение, знак
export function Cover({ src, title, ratio = "16 / 9", radius = 18, compact = false }: { src: string | null; title: string; ratio?: string; radius?: number; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="cover" style={{ aspectRatio: ratio, borderRadius: radius }}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <div className="cover-gen">
          <Mark size={compact ? 18 : 26} color="#f4f5f7" />
          {!compact && (
            <div className="clamp-3" style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.1, letterSpacing: "-0.02em", maxWidth: "85%" }}>
              {title}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
