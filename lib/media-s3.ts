import crypto from "crypto";
import {
  CompleteMultipartUploadCommand, CreateMultipartUploadCommand, DeleteObjectCommand, GetBucketCorsCommand, GetObjectCommand,
  HeadObjectCommand, ListPartsCommand, PutBucketCorsCommand, PutObjectCommand, S3Client, UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { countParts, partSize } from "./parts";

/*
  Видео и файлы уроков в закрытом хранилище Timeweb. В базе путь начинается с «tw/».
  Без ключей всё работает по-старому, через Supabase. Файлы отдаёт само хранилище по ссылке на несколько часов.
*/
const env = () => ({
  bucket: process.env.TIMEWEB_BUCKET?.trim() || "",
  accessKeyId: process.env.TIMEWEB_ACCESS_KEY?.trim() || "",
  secretAccessKey: process.env.TIMEWEB_SECRET_KEY?.trim() || "",
});
export const s3Ready = () => Object.values(env()).every(Boolean);
export const isS3 = (path?: string | null): path is `tw/${string}` => !!path && /^tw\/(big\/)?[a-z0-9-]+\.[a-z0-9]{1,5}$/.test(path);

let saved: S3Client | null = null;
const client = () => {
  const { accessKeyId, secretAccessKey } = env();
  return (saved ??= new S3Client({
    endpoint: process.env.TIMEWEB_ENDPOINT || "https://s3.twcstorage.ru", region: "ru-1", forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    // Свои контрольные суммы SDK понимает только Amazon
    requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
  }));
};
const at = (Key: string) => ({ Bucket: env().bucket, Key });
const missing = (e: unknown) => (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404;

export const extOf = (name: string) => name.match(/\.([a-z0-9]{1,5})$/i)?.[1].toLowerCase() || "bin";
export const newKey = (name: string) => `tw/${crypto.randomUUID()}.${extOf(name)}`;
export const bigKey = (hash: string, size: number, name: string) => `tw/big/${hash}-${size}.${extOf(name)}`;

export async function s3Size(key: string): Promise<number> {
  try {
    return (await client().send(new HeadObjectCommand(at(key)))).ContentLength ?? 0;
  } catch (e) {
    if (missing(e)) return 0;
    throw e;
  }
}
export const putUrl = (key: string) => getSignedUrl(client(), new PutObjectCommand(at(key)), { expiresIn: 7200 });
export const partUrl = (key: string, session: string, n: number) =>
  getSignedUrl(client(), new UploadPartCommand({ ...at(key), UploadId: session, PartNumber: n + 1 }), { expiresIn: 7200 });
export const viewUrl = (key: string, seconds: number, download?: string) =>
  getSignedUrl(client(), new GetObjectCommand({
    ...at(key), ...(download ? { ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(download)}` } : {}),
  }), { expiresIn: seconds });
export const putBytes = (key: string, Body: Uint8Array, ContentType: string) => client().send(new PutObjectCommand({ ...at(key), Body, ContentType }));
export const putPart = (key: string, session: string, n: number, Body: Uint8Array) =>
  client().send(new UploadPartCommand({ ...at(key), UploadId: session, PartNumber: n + 1, Body }));
export const s3Remove = (key: string) => client().send(new DeleteObjectCommand(at(key)));

async function partsOf(key: string, session: string) {
  const list: { n: number; tag: string; size: number }[] = [];
  for (let mark: string | undefined; ; ) {
    const r = await client().send(new ListPartsCommand({ ...at(key), UploadId: session, PartNumberMarker: mark }));
    for (const p of r.Parts || []) list.push({ n: p.PartNumber! - 1, tag: p.ETag!, size: p.Size! });
    if (!r.IsTruncated || !r.NextPartNumberMarker) return list;
    mark = r.NextPartNumberMarker;
  }
}
// Начать загрузку частями или продолжить прежнюю
export async function openBig(key: string, size: number, type: string, session?: string) {
  if ((await s3Size(key)) === size) return { session: "", done: Array.from({ length: countParts(size) }, (_, i) => i) };
  if (session) {
    try {
      const done = (await partsOf(key, session)).filter((p) => p.size === partSize(size, p.n)).map((p) => p.n);
      return { session, done };
    } catch (e) {
      if (!missing(e)) throw e;
    }
  }
  const r = await client().send(new CreateMultipartUploadCommand({ ...at(key), ContentType: type }));
  return { session: r.UploadId!, done: [] as number[] };
}
// Собрать части в один файл. Повторный вызов ничего не портит
export async function finishBig(key: string, size: number, session: string) {
  if ((await s3Size(key)) === size) return true;
  if (!session) return false;
  const good = (await partsOf(key, session)).filter((p) => p.size === partSize(size, p.n)).sort((a, b) => a.n - b.n);
  if (good.length !== countParts(size)) return false;
  await client().send(new CompleteMultipartUploadCommand({
    ...at(key), UploadId: session, MultipartUpload: { Parts: good.map((p) => ({ PartNumber: p.n + 1, ETag: p.tag })) },
  }));
  return (await s3Size(key)) === size;
}

// Разрешить загрузку и чтение PDF прямо из приложения. Делается один раз
export async function allowApp(origin: string) {
  const rules = await client().send(new GetBucketCorsCommand({ Bucket: env().bucket })).then((r) => r.CORSRules || [], () => []);
  if (rules.some((r) => r.AllowedOrigins?.includes(origin) && r.AllowedMethods?.includes("PUT") && r.ExposeHeaders?.includes("Content-Range"))) return;
  await client().send(new PutBucketCorsCommand({ Bucket: env().bucket, CORSConfiguration: { CORSRules: [...rules, {
    AllowedOrigins: [origin], AllowedMethods: ["GET", "HEAD", "PUT"], AllowedHeaders: ["*"],
    ExposeHeaders: ["Content-Length", "Content-Range", "Accept-Ranges", "Content-Encoding", "ETag"], MaxAgeSeconds: 3600,
  }] } }));
}
