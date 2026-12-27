"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { tgApp } from "@/lib/client";

type SafariVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

export function VideoStage({ children, active, ratio }: { children: ReactNode; active: boolean; ratio: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  const [zoom, setZoom] = useState(false);
  const ownsTelegram = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = frame.current;
    if (!node || !zoom) return;
    const center = () => {
      node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
      node.scrollTop = (node.scrollHeight - node.clientHeight) / 2;
    };
    center();
    window.addEventListener("resize", center);
    return () => window.removeEventListener("resize", center);
  }, [zoom]);
  useEffect(() => {
    const tg = tgApp();
    const leave = () => {
      setZoom(false);
      setWide(false);
    };
    const changed = () => {
      if (!document.fullscreenElement) leave();
    };
    const tgChanged = () => {
      if (ownsTelegram.current && !tg.isFullscreen) {
        ownsTelegram.current = false;
        leave();
      }
    };
    const failed = () => {
      ownsTelegram.current = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) {
        if (ownsTelegram.current && tg?.isFullscreen) tg.exitFullscreen();
        ownsTelegram.current = false;
        leave();
      }
    };
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("keydown", escape);
    tg?.onEvent?.("fullscreenChanged", tgChanged);
    tg?.onEvent?.("fullscreenFailed", failed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("keydown", escape);
      tg?.offEvent?.("fullscreenChanged", tgChanged);
      tg?.offEvent?.("fullscreenFailed", failed);
      if (ownsTelegram.current && tg?.isFullscreen) tg.exitFullscreen();
    };
  }, []);
  const toggle = async () => {
    const el = box.current,
      tg = tgApp();
    if (!el) return;
    if (wide) {
      setWide(false);
      setZoom(false);
      if (document.fullscreenElement === el) await document.exitFullscreen().catch(() => {});
      if (ownsTelegram.current && tg?.isFullscreen) tg.exitFullscreen();
      ownsTelegram.current = false;
      return;
    }
    const video = el.querySelector("video") as SafariVideo | null;
    if (!document.fullscreenEnabled && video?.webkitEnterFullscreen && video.readyState) {
      try {
        video.webkitEnterFullscreen();
        return;
      } catch {
        /* use the expanded web view */
      }
    }
    setWide(true);
    if (document.fullscreenEnabled && el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        /* embedded windows can refuse fullscreen */
      }
    }
    if (tg?.isVersionAtLeast?.("8.0") && tg.requestFullscreen && !tg.isFullscreen) {
      ownsTelegram.current = true;
      try {
        tg.requestFullscreen();
      } catch {
        ownsTelegram.current = false;
      }
    }
  };
  return (
    <div ref={box} className="lesson-stage" data-wide={wide} style={{ aspectRatio: String(ratio) }}>
      <div ref={frame} className="lesson-frame" data-zoom={zoom}>
        {children}
      </div>
      {(active || wide) && (
        <div className="lesson-tools">
          {wide && (
            <button type="button" onClick={() => setZoom(!zoom)} aria-pressed={zoom}>
              {zoom ? "1×" : "Увеличить"}
            </button>
          )}
          <button type="button" onClick={toggle} aria-pressed={wide}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={wide ? "M9 3v6H3m12-6v6h6M3 15h6v6m6 0v-6h6" : "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"} />
            </svg>
            {wide ? "Свернуть" : "На весь экран"}
          </button>
        </div>
      )}
    </div>
  );
}
