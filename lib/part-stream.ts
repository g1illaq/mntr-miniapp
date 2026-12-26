import { PART_BYTES, partName, partSize, requestedBytes, splitSize } from "./parts";

export async function playParts(req: Request, root: string, mime: string) {
  const size = splitSize(root),
    range = req.headers.get("range");
  const span = requestedBytes(range, size);
  if (!size || !span) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  const { start } = span;
  // Bound open-ended requests so a long lesson doesn't keep a single function alive.
  const pdf = mime === "application/pdf";
  const end = !pdf && range?.trim().endsWith("-") ? Math.min(span.end, start + 4 * 1024 ** 2 - 1) : span.end;
  const headers = new Headers({
    "Content-Type": pdf ? "application/pdf" : /^video\/[a-z0-9.+-]+$/i.test(mime) ? mime : "video/mp4",
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
  });
  if (pdf) headers.set("Content-Disposition", 'inline; filename="MNTR.pdf"');
  if (range) headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  const options = { status: range ? 206 : 200, headers };
  if (req.method === "HEAD") return new Response(null, options);

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const abort = new AbortController();
  const signal = AbortSignal.any([req.signal, abort.signal]);
  async function* read() {
    for (let n = Math.floor(start / PART_BYTES); n <= Math.floor(end / PART_BYTES); n++) {
      const first = Math.max(0, start - n * PART_BYTES);
      const last = Math.min(end - n * PART_BYTES, partSize(size, n) - 1);
      const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/authenticated/lessons/${root}/${partName(n)}`;
      const r = await fetch(url, {
        cache: "no-store",
        signal,
        redirect: "error",
        headers: {
          apikey: key,
          Authorization: "Bearer " + key,
          Range: `bytes=${first}-${last}`,
          "Accept-Encoding": "identity",
        },
      });
      if (
        !r.ok ||
        !r.body ||
        (r.status === 206 && r.headers.get("content-range") !== `bytes ${first}-${last}/${partSize(size, n)}`)
      ) {
        await r.body?.cancel();
        throw new Error("Missing video segment");
      }
      const reader = r.body.getReader();
      let skip = r.status === 200 ? first : 0,
        remaining = last - first + 1;
      try {
        while (remaining > 0) {
          const { value, done } = await reader.read();
          if (done) throw new Error("Truncated video segment");
          if (skip >= value.length) {
            skip -= value.length;
            continue;
          }
          const slice = value.subarray(skip, skip + remaining);
          skip = 0;
          remaining -= slice.length;
          yield slice;
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
    }
  }
  const iterator = read();
  const first = await iterator.next().catch(() => null);
  if (!first || first.done) return new Response("Не удалось открыть запись", { status: 502 });
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(first.value);
      },
      async pull(controller) {
        const next = await iterator.next();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      },
      async cancel() {
        abort.abort();
        await iterator.return(undefined);
      },
    }),
    options,
  );
}
