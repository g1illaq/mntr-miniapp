// Run from the project root: node scripts/test-panel.mjs. All bytes and requests stay in memory.
import assert from "node:assert/strict";
import ts from "typescript";
import fs from "node:fs";
function unit(name, deps = {}) {
  const js = ts.transpileModule(fs.readFileSync("lib/" + name + ".ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  new Function("exports", "require", js)(exports, (k) => {
    assert.ok(deps[k], k);
    return deps[k];
  });
  return exports;
}
const parts = unit("parts"),
  { PART_BYTES: B, partName, partSize, countParts, partsRoot, requestedBytes } = parts;
const { playParts } = unit("part-stream", { "./parts": parts });
const size = 482771359,
  count = countParts(size);
const objects = new Map();
const { storedParts } = unit("part-storage", {
  "./parts": parts,
  "./supabase": {
    getServiceClient: () => ({
      storage: {
        from: () => ({
          list: async () => ({
            data: [...objects].map(([n, len]) => ({ name: partName(n), metadata: { size: len } })),
          }),
        }),
      },
    }),
  },
});
let pause = true,
  uploads = 0;
const controller = new AbortController();
const mock = async (path, opts) => {
  const body = JSON.parse(opts.body);
  assert.equal(body.action, "lesson.parts");
  const root = partsRoot(body.hash, body.size);
  assert.ok(root);
  return Response.json(
    body.index == null ? { path: root, done: await storedParts(root) } : { url: String(body.index) },
  );
};
const { uploadLesson, fitsUpload } = unit("lesson-upload", { "./parts": parts, "./client": { api: mock, storageGet: (_, d) => d, storageSet() {} } });
global.XMLHttpRequest = class {
  upload = {};
  open(method, url) {
    assert.equal(method, "PUT");
    this.n = Number(url);
  }
  setRequestHeader() {}
  abort() {
    this.onabort();
  }
  send(body) {
    assert.equal(body.size, partSize(size, this.n));
    assert.ok(!objects.has(this.n));
    this.upload.onprogress({ loaded: body.size });
    objects.set(this.n, body.size);
    uploads++;
    this.status = 200;
    this.onload();
    this.onloadend();
    if (pause && this.n === 1) controller.abort();
  }
};
const file = {
  size,
  type: "video/mp4",
  slice: (start, end) => ({
    size: Math.min(end, size) - start,
    arrayBuffer: async () => new ArrayBuffer(Math.min(end, size) - start),
  }),
};
(async () => {
  const hw = unit("homework", { "./parts": parts });
  const stored = new Map();
  const bucket = {
    info: async () => ({ data: { size: 3000 } }),
    upload: async (k, b) => {
      stored.set(k, b);
      return { error: null };
    },
    list: async (dir) => ({ data: [...stored.keys()].filter((k) => k.startsWith(dir + "/")).map((k) => ({ name: k.slice(dir.length + 1) })) }),
    download: async (k) => (stored.has(k) ? { data: new Blob([stored.get(k)]) } : { error: { statusCode: 404 } }),
  };
  const tasks = unit("homework-store", {
    "./parts": parts,
    "./homework": hw,
    "./part-storage": { storedParts },
    "./media-s3": { isS3: (p) => p.startsWith("tw/"), s3Size: async () => 3000 },
    "./supabase": { getServiceClient: () => ({ storage: { from: () => bucket } }) },
  });
  const task = {
    text: "Упражнение",
    files: ["pdf", "docx"].map((ext) => ({
      name: "Задание." + ext,
      path: "12345678-1234-1234-1234-123456789012." + ext,
      size: 3000,
    })),
  };
  const empty = { text: "", files: [] };
  assert.deepEqual(await tasks.readTask(5), empty);
  assert.deepEqual(await tasks.checkedTask(task), task);
  assert.equal(await tasks.checkedTask({ ...task, files: [{ ...task.files[0], path: "../file.pdf" }] }), null);
  assert.equal(await tasks.checkedTask({ ...task, files: Array(21).fill(task.files[0]) }), null);
  assert.deepEqual(await tasks.checkedTask({ ...task, order: ["l12", "f1", "f0"] }), { ...task, order: ["l12", "f1", "f0"] });
  assert.equal(await tasks.checkedTask({ ...task, order: ["../x"] }), null);
  const cloud = { text: "", files: [{ name: "Слайд.jpg", path: "tw/12345678-1234-1234-1234-123456789012.jpg", size: 3000 }] };
  assert.deepEqual(await tasks.checkedTask(cloud), cloud);
  assert.equal(await tasks.checkedTask({ text: "", files: [{ ...cloud.files[0], size: 3001 }] }), null);
  assert.equal(await tasks.checkedTask({ text: "", files: [{ ...cloud.files[0], name: "Слайд.pdf" }] }), null);
  assert.deepEqual(hw.inTaskOrder([{ id: "l1" }, { id: "l2" }, { id: "f0" }], ["f0", "l1"]).map((x) => x.id), ["f0", "l1", "l2"]);
  await tasks.writeTask(5, task);
  assert.deepEqual(await tasks.readTask(5), task);
  assert.deepEqual(await tasks.readTask(6), empty);
  assert.deepEqual(await tasks.countTasks(), { 5: { files: 2, text: true } });
  await tasks.writeTask(5, empty);
  assert.deepEqual(await tasks.readTask(5), empty);
  console.log("OK optional homework, two files, isolation by lesson, removal");
  assert.ok(fitsUpload({ name: "book.pdf", type: "", size: 225788448 }));
  assert.ok(fitsUpload({ type: "application/pdf", size: parts.PDF_BYTES }));
  assert.ok(!fitsUpload({ type: "application/pdf", size: parts.PDF_BYTES + 1 }));
  assert.ok(!fitsUpload({ type: "application/zip", size: 225788448 }));
  assert.equal(count, 15);
  await assert.rejects(
    uploadLesson(file, controller.signal, () => {}),
    { name: "AbortError" },
  );
  assert.equal(uploads, 2);
  pause = false;
  const root = await uploadLesson(file, new AbortController().signal, () => {});
  assert.equal(uploads, 15);
  assert.equal((await storedParts(root)).length, 15);
  objects.set(14, 101);
  assert.equal((await storedParts(root)).length, 14);
  assert.equal(parts.splitSize(root), size);
  assert.equal(parts.splitSize(root + "/other"), 0);
  assert.equal(requestedBytes("bytes=12-2", size), null);
  assert.equal(requestedBytes("bytes=-0", size), null);
  assert.equal(requestedBytes("bytes=0-1,4-5", size), null);
  global.fetch = async (url, { headers }) => {
    const n = Number(url.split("/").pop().split(".")[0]);
    const length = partSize(size, n);
    const { start, end } = requestedBytes(headers.Range, length);
    return new Response(new Uint8Array(end - start + 1).fill(n), {
      status: 206,
      headers: { "Content-Range": `bytes ${start}-${end}/${length}` },
    });
  };
  const play = (range, method = "GET") =>
    playParts(new Request("http://localhost", { method, headers: range ? { range } : {} }), root, "video/mp4");
  const pdf = await playParts(
    new Request("http://localhost", { headers: { range: "bytes=" + (B - 2) + "-" + (B + 1) } }),
    root,
    "application/pdf",
  );
  assert.equal(pdf.status, 206);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.deepEqual([...new Uint8Array(await pdf.arrayBuffer())], [0, 0, 1, 1]);
  const head = await play(null, "HEAD");
  assert.equal(head.headers.get("content-length"), String(size));
  assert.equal((await play("bytes=" + size + "-")).status, 416);
  const bytes = async (r) => Array.from(new Uint8Array(await (await play(r)).arrayBuffer()));
  assert.deepEqual(await bytes("bytes=0-1"), [0, 0]);
  assert.deepEqual(await bytes("bytes=-3"), [14, 14, 14]);
  assert.deepEqual(await bytes(`bytes=${B - 2}-${B + 1}`), [0, 0, 1, 1]);
  const open = await play("bytes=30-");
  assert.equal(open.status, 206);
  assert.equal(open.headers.get("content-range"), "bytes 30-4194333/" + size);
  await open.body.cancel();
  let total = 0;
  for await (const chunk of (await play(null)).body) {
    assert.equal(chunk[0], Math.floor(total / B));
    total += chunk.length;
  }
  assert.equal(total, size);
  objects.clear();
  const pdfRoot = await uploadLesson({ ...file, type: "application/pdf" }, new AbortController().signal, () => {});
  assert.equal((await storedParts(pdfRoot)).length, count);
  console.log(
    "OK video and PDF",
    size,
    "bytes,",
    count,
    "parts, pause/resume, completeness, full stream, HEAD, seek across boundary, suffix, invalid range, cancellation",
  );
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
