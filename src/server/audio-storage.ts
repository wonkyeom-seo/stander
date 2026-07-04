import fs from "node:fs/promises";
import path from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const AUDIO_DIR = path.join(process.cwd(), "data", "audio");

function safeLocalPath(key: string): string {
  const resolved = path.resolve(AUDIO_DIR, key.replaceAll("/", path.sep));
  const root = path.resolve(AUDIO_DIR);
  if (!resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error("INVALID_OBJECT_KEY");
  }
  return resolved;
}

export async function writeLocalAudio(
  key: string,
  data: ArrayBuffer,
): Promise<void> {
  const filePath = safeLocalPath(key);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, Buffer.from(data));
}

export async function readLocalAudio(key: string): Promise<Buffer> {
  return fs.readFile(safeLocalPath(key));
}

function s3Client(): S3Client {
  return new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION ?? "auto",
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    },
  });
}

export async function createUploadUrl(
  objectKey: string,
  contentType: string,
): Promise<string> {
  return getSignedUrl(
    s3Client(),
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: objectKey,
      ContentType: contentType,
    }),
    { expiresIn: 600 },
  );
}

export async function createDownloadUrl(objectKey: string): Promise<string> {
  return getSignedUrl(
    s3Client(),
    new GetObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: objectKey,
    }),
    { expiresIn: 900 },
  );
}
