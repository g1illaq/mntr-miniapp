"use client";

import { useEffect, useState, type ReactNode } from "react";

// Кольцо недели повторяет знак mntr comm: окружность и три узла.
// Каждый пройденный материал дорисовывает треть кольца и зажигает следующий узел.
// Три из трех — и кольцо выглядит ровно как логотип.
export function WeekRing({ count, goal = 3, size = 248, children }: { count: number; goal?: number; size?: number; children?: ReactNode }) {
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const t = requestAnimationFrame(() => setDrawn(Math.min(count, goal)));
    return () => cancelAnimationFrame(t);
  }, [count, goal]);

  const stroke = size * 0.05;
  const r = size / 2 - size * 0.08;
  const c = size / 2;
  const C = 2 * Math.PI * r;
  const nodeR = size * 0.05;
  // Узлы как в логотипе: верх, правый низ, левый низ (по часовой)
  const angles = [-90, 30, 150];
  const nodes = angles.map((a) => ({ x: c + r * Math.cos((a * Math.PI) / 180), y: c + r * Math.sin((a * Math.PI) / 180) }));
  // Узел i загорается, когда пройдено: правый низ — 1, левый низ — 2, верх — 3
  const litAt = [3, 1, 2];

  return (
    <div style={{ position: "relative", width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Пройдено ${Math.min(count, goal)} из ${goal} на этой неделе`}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--ring-dim)" strokeWidth={stroke} />
        <circle
          className="ring-arc"
          cx={c} cy={c} r={r} fill="none" stroke="var(--ring-base)" strokeWidth={stroke}
          strokeDasharray={C} strokeDashoffset={C * (1 - drawn / goal)}
          transform={`rotate(-90 ${c} ${c})`}
        />
        {nodes.map((n, i) => {
          const lit = drawn >= litAt[i];
          return (
            <g key={i}>
              <circle cx={n.x} cy={n.y} r={nodeR + stroke * 0.45} fill="var(--bg)" />
              <circle className="ring-node" cx={n.x} cy={n.y} r={lit ? nodeR : nodeR * 0.72} fill={lit ? "var(--blue)" : "var(--raised)"} />
            </g>
          );
        })}
      </svg>
      {children && (
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          {children}
        </div>
      )}
    </div>
  );
}

// Знак логотипа — для шапки и пустых состояний
export function Mark({ size = 28, color = "currentColor" }: { size?: number; color?: string }) {
  const c = 16, r = 11;
  const pts = [-90, 30, 150].map((a) => [c + r * Math.cos((a * Math.PI) / 180), c + r * Math.sin((a * Math.PI) / 180)]);
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={2.6} />
      {pts.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={4.6} fill="var(--bg)" />
          <circle cx={x} cy={y} r={3.2} fill="var(--blue)" />
        </g>
      ))}
    </svg>
  );
}

// Кольцо урока: тот же знак, закрашивается по мере просмотра
export function LessonRing({ share, size = 34 }: { share: number; size?: number }) {
  const C = 2 * Math.PI * 12, full = share >= 1;
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" role="img" aria-label={full ? "Пройден" : share > 0 ? `Просмотрено ${Math.round(share * 100)}%` : "Не начат"} style={{ flex: "none" }}>
      <circle cx={17} cy={17} r={12} fill="none" stroke="var(--ring-dim)" strokeWidth={3} />
      {share > 0 && <circle className="ring-arc" cx={17} cy={17} r={12} fill="none" stroke="var(--ring-base)" strokeWidth={3} strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, share))} transform="rotate(-90 17 17)" />}
      {[-90, 30, 150].map((a, i) => {
        const x = 17 + 12 * Math.cos((a * Math.PI) / 180), y = 17 + 12 * Math.sin((a * Math.PI) / 180), lit = full || share >= [2, 1 / 3, 2 / 3][i];
        return <circle key={a} cx={x} cy={y} r={3.4} fill={lit ? "var(--blue)" : "#9fb0d3"} stroke="var(--bg)" strokeWidth={1.6} />;
      })}
      {full && <path d="M12.5 17.5l3.2 3.2 6-6.4" fill="none" stroke="var(--blue)" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
