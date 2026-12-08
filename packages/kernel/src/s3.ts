// Managed by nerdapply-shared (repo-kit/files/packages/kernel/src/s3.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The one door for S3 (nerdapply-shared codebase/STANDARD.md §4). One client per region per
// process, the region from env.ts, and the few operations most code needs. A caller that needs
// another command uses s3Client() with the SDK's command classes. Nothing outside this file makes
// a client. nd-guard's `s3` door holds that.
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type ListObjectsV2CommandOutput,
  type PutObjectCommandInput,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { awsRegion } from "./env.ts";

const clients = new Map<string, S3Client>();
let override: S3Client | undefined;

/** The S3 client for a region (default: env.ts awsRegion()). */
export function s3Client(region?: string): S3Client {
  if (override) return override;
  const r = region ?? awsRegion();
  let c = clients.get(r);
  if (!c) {
    c = new S3Client({ region: r });
    clients.set(r, c);
  }
  return c;
}

/**
 * A client with settings of its own (credentials, checksum rules), not shared. A web app on
 * Vercel signs in with its own role. Region default: env.ts awsRegion(). setS3Client() still wins.
 */
export function s3ClientWith(config: S3ClientConfig): S3Client {
  if (override) return override;
  return new S3Client({ ...config, region: config.region ?? awsRegion() });
}

/** Tests: route every call to this client (a fake). Pass nothing to go back to real clients. */
export function setS3Client(next?: S3Client): void {
  override = next;
}

/** An object's bytes, or null when it does not exist. */
export async function getObjectBytes(bucket: string, key: string): Promise<Uint8Array | null> {
  try {
    const out = await s3Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    return out.Body ? await out.Body.transformToByteArray() : new Uint8Array();
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

/** An object as UTF-8 text, or null when it does not exist. */
export async function getObjectText(bucket: string, key: string): Promise<string | null> {
  const bytes = await getObjectBytes(bucket, key);
  return bytes === null ? null : new TextDecoder().decode(bytes);
}

/** Write an object. Extra fields (ContentType, ServerSideEncryption, SSEKMSKeyId) pass through. */
export async function putObject(
  bucket: string,
  key: string,
  body: NonNullable<PutObjectCommandInput["Body"]>,
  extra: Omit<PutObjectCommandInput, "Bucket" | "Key" | "Body"> = {},
): Promise<void> {
  await s3Client().send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ...extra }));
}

/** Size, type and ETag of an object, or null when it does not exist. */
export async function headObject(
  bucket: string,
  key: string,
): Promise<{ size: number; contentType?: string | undefined; etag?: string | undefined; lastModified?: Date | undefined } | null> {
  try {
    const out = await s3Client().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { size: out.ContentLength ?? 0, contentType: out.ContentType, etag: out.ETag, lastModified: out.LastModified };
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

/** Every object under a prefix. Follows continuation tokens. */
export async function listObjects(
  bucket: string,
  prefix: string,
): Promise<NonNullable<ListObjectsV2CommandOutput["Contents"]>> {
  const out: NonNullable<ListObjectsV2CommandOutput["Contents"]> = [];
  let token: string | undefined;
  do {
    const page = await s3Client().send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: token }),
    );
    out.push(...(page.Contents ?? []));
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return out;
}

/** A short-lived signed GET link (default 5 minutes). */
export async function signedGetUrl(
  bucket: string,
  key: string,
  opts: { expiresIn?: number; filename?: string; contentType?: string } = {},
): Promise<string> {
  const cmd = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ...(opts.filename ? { ResponseContentDisposition: `attachment; filename="${opts.filename.replace(/"/g, "")}"` } : {}),
    ...(opts.contentType ? { ResponseContentType: opts.contentType } : {}),
  });
  // Loaded on first use, so a Lambda that never signs a link never loads the presigner.
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  return getSignedUrl(s3Client(), cmd, { expiresIn: opts.expiresIn ?? 300 });
}

function isNotFound(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name;
  const status = (e as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode;
  return name === "NoSuchKey" || name === "NotFound" || status === 404;
}
