"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { openLink, storageGet, storageSet } from "@/lib/client";
import { fileKind } from "@/lib/homework";
import { useApp } from "./ctx";
import { BackButton } from "./dawn";

// PDF и картинки открываем внутри миниапа. Word, Excel и архивы показать нельзя, их отдаём на скачивание
export function useOpenFile() {
  const { push } = useApp();
  return useCallback((src: string, name: string, as?: "pdf" | "image") => {
    const kind = as ?? (/\.pdf$/i.test(name) ? "pdf" : fileKind(name) === "image" ? "image" : null);
    if (!kind) return openLink(new URL(src, location.origin).href);
    document.querySelectorAll<HTMLMediaElement>("video, audio").forEach((v) => v.pause());
    push({ type: "file", src, name, kind });
  }, [push]);
}

const ZOOMS = [1, 1.5, 2, 3];
const PLACE = "mntr_pdf_page";

export function FileView({ src, name, kind }: { src: string; name: string; kind: "pdf" | "image" }) {
  const { pop } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0), [page, setPage] = useState(0), [count, setCount] = useState(0);
  const change = (to: number) => {
    const el = box.current;
    if (!el) return;
    // Держим на месте то, что было в середине экрана
    const x = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth, y = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
    setZoom(to);
    requestAnimationFrame(() => el.scrollTo(x * el.scrollWidth - el.clientWidth / 2, y * el.scrollHeight - el.clientHeight / 2));
  };
  const seen = useCallback((n: number, of: number) => { setPage(n); setCount(of); }, []);
  return (
    <div className="push file-view" role="dialog" aria-label={name}>
      <div className="topbar">
        <BackButton onClick={pop} />
        <span className="file-name"><b>{name.replace(/\.\w+$/, "")}</b>{count > 0 && <small className="t-num">{page} из {count}</small>}</span>
        <span className="file-zoom">
          <button onClick={() => change(zoom - 1)} disabled={!zoom} aria-label="Уменьшить">−</button>
          <button onClick={() => change(zoom + 1)} disabled={zoom === ZOOMS.length - 1} aria-label="Увеличить">+</button>
        </span>
      </div>
      <div className="file-box" ref={box}>
        <div style={{ width: `${ZOOMS[zoom] * 100}%` }}>
          {kind === "pdf" ? <Pdf src={src} name={name} zoom={ZOOMS[zoom]} box={box} onPage={seen} /> : <Picture src={src} name={name} />}
        </div>
      </div>
    </div>
  );
}

function Picture({ src, name }: { src: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="file-note" role="alert">Картинка не открылась. Вернитесь в урок и попробуйте ещё раз.</p>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={name} onError={() => setFailed(true)} />;
}

type Box = { current: HTMLDivElement | null };
function Pdf({ src, name, zoom, box, onPage }: { src: string; name: string; zoom: number; box: Box; onPage: (n: number, of: number) => void }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null), [ratio, setRatio] = useState(1.414);
  const [failed, setFailed] = useState(false), [tries, setTry] = useState(0);
  useEffect(() => {
    let live = true, close = () => {};
    (async () => {
      const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
      pdf.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      if (!live) return;
      // Большой учебник не скачиваем целиком: берём только куски для открытых страниц
      const task = pdf.getDocument({
        url: new URL(src, location.origin).href, disableAutoFetch: true, disableStream: true, rangeChunkSize: 262144,
        cMapUrl: "/pdfjs/cmaps/", standardFontDataUrl: "/pdfjs/standard_fonts/", wasmUrl: "/pdfjs/wasm/", iccUrl: "/pdfjs/iccs/",
      });
      close = () => void task.destroy();
      const d = await task.promise, first = (await d.getPage(1)).getViewport({ scale: 1 });
      if (!live) return;
      setRatio(first.height / first.width);
      setDoc(d);
    })().catch((e) => { if (live) { console.error(e); setFailed(true); } });
    return () => { live = false; close(); };
  }, [src, tries]);

  // Номер страницы и место, где остановились
  useEffect(() => {
    const el = box.current;
    if (!doc || !el) return;
    const pages = () => [...el.querySelectorAll<HTMLElement>("[data-page]")];
    const key = name + "|" + doc.numPages, was = storageGet<Record<string, number>>(PLACE, {})[key];
    if (was > 1) el.scrollTo(0, pages()[was - 1]?.offsetTop ?? 0);
    let save: ReturnType<typeof setTimeout>;
    const look = () => {
      const middle = el.scrollTop + el.clientHeight / 2, n = Math.max(1, pages().filter((p) => p.offsetTop <= middle).length);
      onPage(n, doc.numPages);
      clearTimeout(save);
      save = setTimeout(() => storageSet(PLACE, { ...storageGet<Record<string, number>>(PLACE, {}), [key]: n }), 400);
    };
    look();
    el.addEventListener("scroll", look, { passive: true });
    return () => { clearTimeout(save); el.removeEventListener("scroll", look); };
  }, [doc, box, name, onPage]);

  if (failed) return <div className="file-note" role="alert"><p>Файл не открылся. Проверьте интернет.</p><button className="btn btn-ghost" onClick={() => { setFailed(false); setTry(tries + 1); }}>Попробовать ещё раз</button></div>;
  if (!doc) return <p className="file-note" role="status">Открываем файл…</p>;
  return <>{Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} n={i + 1} zoom={zoom} ratio={ratio} box={box} />)}</>;
}

// Страницу рисуем, когда она рядом с экраном, и освобождаем память, когда ушла далеко
function Page({ doc, n, zoom, ratio, box }: { doc: PDFDocumentProxy; n: number; zoom: number; ratio: number; box: Box }) {
  const place = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false), [shape, setShape] = useState(ratio);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: box.current, rootMargin: "100% 0px" });
    if (place.current) o.observe(place.current);
    return () => o.disconnect();
  }, [box]);
  useEffect(() => {
    const el = place.current;
    if (!near || !el) return;
    let live = true, task: RenderTask | null = null;
    const canvas = document.createElement("canvas");
    (async () => {
      const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
      if (!live) return;
      setShape(base.height / base.width);
      // iPhone не рисует слишком большие холсты
      const wide = Math.min(el.clientWidth * Math.min(devicePixelRatio || 1, 2), 2600, Math.sqrt(12e6 / (base.height / base.width)));
      const viewport = page.getViewport({ scale: wide / base.width });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      task = page.render({ canvas, viewport });
      await task.promise;
      if (live) el.replaceChildren(canvas);
    })().catch((e) => { if (live && e?.name !== "RenderingCancelledException") console.error(e); });
    return () => {
      live = false;
      task?.cancel();
      canvas.width = canvas.height = 0;
      canvas.remove();
    };
  }, [near, doc, n, zoom]);
  return <div ref={place} className="file-page" data-page={n} style={{ aspectRatio: `1 / ${shape}` }} aria-label={`Страница ${n}`} />;
}
