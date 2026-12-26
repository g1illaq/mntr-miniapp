import { getServiceClient } from "./supabase";
import { countParts, partName, partSize, splitSize } from "./parts";

// An upload is only attached to a lesson once all objects have the expected lengths.
export async function storedParts(root: string) {
  const size = splitSize(root);
  if (!size) throw new Error("Invalid upload");
  const bucket = getServiceClient().storage.from("lessons");
  const present: number[] = [];
  for (let offset = 0; offset < countParts(size); offset += 100) {
    const { data, error } = await bucket.list(root, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw error;
    for (const row of data) {
      const n = Number(row.name.split(".")[0]);
      if (
        Number.isInteger(n) &&
        n >= 0 &&
        n < countParts(size) &&
        row.name === partName(n) &&
        Number(row.metadata?.size) === partSize(size, n)
      )
        present.push(n);
    }
    if (data.length < 100) break;
  }
  return present;
}
