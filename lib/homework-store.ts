import { getServiceClient } from "./supabase";
import { type Task, type TaskSize, type Resource, validFile, MAX_FILES } from "./homework";
import { countParts, splitSize, SINGLE_BYTES } from "./parts";
import { isS3, s3Size } from "./media-s3";
import { storedParts } from "./part-storage";

const bucket = () => getServiceClient().storage.from("lessons");
const key = (id: number) => "homework-v1/" + id + ".json";

// One private manifest per stable lesson id, independent of the order of lessons.
export async function readTask(id: number): Promise<Task> {
  const { data, error } = await bucket().download(key(id), {}, { cache: "no-store" });
  if (error) {
    if (String(error.statusCode) === "404" || error.message === "Object not found") return { text: "", files: [] };
    throw error;
  }
  return JSON.parse(await data.text());
}

// Сколько файлов добавлено к каждому уроку: для списка уроков в админке
export async function taskIds(): Promise<number[]> {
  const { data, error } = await bucket().list("homework-v1", { limit: 1000 });
  if (error) throw error;
  return (data || []).map((f) => parseInt(f.name)).filter((id) => id > 0);
}

export async function countTasks(): Promise<Record<number, TaskSize>> {
  const ids = await taskIds();
  return Object.fromEntries(
    await Promise.all(ids.map(async (id) => {
      const task = await readTask(id);
      return [id, { files: task.files.length, text: !!task.text }] as const;
    })),
  );
}

export async function checkedTask(value: unknown): Promise<Task | null> {
  const task = value as Task;
  if (
    !task ||
    typeof task.text !== "string" ||
    task.text.length > 4000 ||
    !Array.isArray(task.files) ||
    task.files.length > MAX_FILES ||
    (task.order !== undefined &&
      (!Array.isArray(task.order) || task.order.length > 100 || !task.order.every((x) => /^[lf]\d{1,12}$/.test(String(x)))))
  )
    return null;
  const files: Resource[] = [];
  for (const file of task.files) {
    if (!file || !validFile(file) || typeof file.path !== "string") return null;
    const { name, path, size } = file;
    const split = splitSize(path);
    if (isS3(path)) {
      if (!name.toLowerCase().endsWith(path.slice(path.lastIndexOf("."))) || (await s3Size(path)) !== size) return null;
    } else if (split) {
      if (
        split !== size ||
        !name.toLowerCase().endsWith(".pdf") ||
        (await storedParts(path)).length !== countParts(size)
      )
        return null;
    } else {
      if (
        !/^[a-f0-9-]{36}\.[a-z0-9]{1,5}$/.test(path) ||
        size > SINGLE_BYTES ||
        !name.toLowerCase().endsWith(path.slice(36))
      )
        return null;
      const { data, error } = await bucket().info(path);
      if (error || Number(data?.size ?? data?.metadata?.size) !== size) return null;
    }
    files.push({ name, path, size });
  }
  return { text: task.text.trim(), files, ...(task.order ? { order: task.order.map(String) } : {}) };
}

export async function writeTask(id: number, task: Task) {
  const { error } = await bucket().upload(key(id), Buffer.from(JSON.stringify(task)), {
    upsert: true,
    contentType: "application/json",
    cacheControl: "0",
  });
  if (error) throw error;
}
