import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import crypto from "node:crypto";
import path from "node:path";

export interface UploadResult {
  key: string;
  url: string;
}

export interface StorageProvider {
  uploadBuffer(
    buffer: Buffer,
    options: { key?: string; folder?: string; contentType: string; ext?: string }
  ): Promise<UploadResult>;
  uploadFromUrl(
    sourceUrl: string,
    options?: { key?: string; folder?: string }
  ): Promise<UploadResult>;
  deleteObject(keyOrUrl: string): Promise<void>;
}

function sanitizeExt(ext?: string, contentType?: string): string {
  if (ext) {
    const clean = ext.startsWith(".") ? ext.toLowerCase() : `.${ext.toLowerCase()}`;
    if (/^\.[a-z0-9]{2,5}$/.test(clean)) return clean;
  }
  if (contentType?.includes("png")) return ".png";
  if (contentType?.includes("webp")) return ".webp";
  if (contentType?.includes("avif")) return ".avif";
  return ".jpg";
}

export class R2StorageService implements StorageProvider {
  private client: S3Client | null = null;

  private getConfig() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucket = process.env.R2_BUCKET_NAME;
    const publicUrl = (process.env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "");

    if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
      throw new Error(
        "Missing R2 configuration (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL)."
      );
    }

    return { accountId, accessKeyId, secretAccessKey, bucket, publicUrl };
  }

  private getClient(): S3Client {
    if (this.client) return this.client;
    const { accountId, accessKeyId, secretAccessKey } = this.getConfig();

    this.client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId, secretAccessKey },
    });

    return this.client;
  }

  async uploadBuffer(
    buffer: Buffer,
    options: { key?: string; folder?: string; contentType: string; ext?: string }
  ): Promise<UploadResult> {
    const { bucket, publicUrl } = this.getConfig();
    const client = this.getClient();

    const ext = sanitizeExt(options.ext, options.contentType);
    const folder = (options.folder ?? "products").replace(/^\/+|\/+$/g, "");
    const key =
      options.key ?? `${folder}/${crypto.randomUUID()}${ext}`;

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: options.contentType,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    return {
      key,
      url: `${publicUrl}/${key}`,
    };
  }

  async uploadFromUrl(
    sourceUrl: string,
    options?: { key?: string; folder?: string }
  ): Promise<UploadResult> {
    const response = await fetch(sourceUrl, {
      headers: {
        "User-Agent": "HoppCatalogIngest/1.0 (+https://hopp.demo)",
      },
    });

    if (!response.ok) {
      throw new Error(
        `Failed to fetch remote image (${response.status}): ${sourceUrl}`
      );
    }

    const contentType = response.headers.get("content-type") || "image/jpeg";
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const urlExt = path.extname(new URL(sourceUrl).pathname);

    return this.uploadBuffer(buffer, {
      key: options?.key,
      folder: options?.folder,
      contentType,
      ext: urlExt || undefined,
    });
  }

  async deleteObject(keyOrUrl: string): Promise<void> {
    const { bucket, publicUrl } = this.getConfig();
    const client = this.getClient();

    const key = keyOrUrl.startsWith(publicUrl)
      ? keyOrUrl.slice(publicUrl.length).replace(/^\/+/, "")
      : keyOrUrl.replace(/^\/+/, "");

    if (!key) return;

    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
  }
}

export const storageService: StorageProvider = new R2StorageService();
