// Managed by nerdapply-shared (repo-kit/files/packages/llm/src/vertex.ts). Do not edit it in this
// repo. Change it in nerdapply-shared, and the daily sweep brings the new copy here by pull request.
//
// The Vertex Gemini client. Vertex only: there is no AI Studio path, because Developer API keys
// are refused by Vertex and the shared one is capped.
//
// Credentials are a Google service-account key. The repo reads it from its secret (pass the
// secret id to vertexClientFromSecret) or sets GOOGLE_VERTEX_SA_JSON. Without one the SDK would
// fall back to Application Default Credentials, which a Lambda does not have, so this refuses
// instead of failing later with a confusing auth error. Every client passes `vertexai: true`,
// because the SDK otherwise reads GOOGLE_GENAI_USE_VERTEXAI from the environment.
//
// Project: VERTEX_PROJECT, else collegeadmit-auth. Location: VERTEX_LOCATION, else global.
//
// The kernel is imported by relative path because package names differ per repo (see spend.ts).
import { GoogleGenAI, type GoogleGenAIOptions } from "@google/genai";
import { env } from "../../kernel/src/env.ts";
import { secretString } from "../../kernel/src/secrets.ts";

export const DEFAULT_VERTEX_PROJECT = "collegeadmit-auth";
export const DEFAULT_VERTEX_LOCATION = "global";

/** The one surface of the SDK the door calls. Tests hand in a fake with the same shape. */
export interface GenerateClient {
  models: Pick<GoogleGenAI["models"], "generateContent">;
}

export interface VertexOptions {
  /** The service-account key, parsed or as the JSON string from the secret. */
  credentials?: Record<string, unknown> | string;
  project?: string;
  location?: string;
  /** Makes the SDK client. Tests pass a fake. Default: new GoogleGenAI(options). */
  sdk?: (options: GoogleGenAIOptions) => GenerateClient;
}

/** The key as an object. Errors say what is wrong, never what the key holds. */
export function parseServiceAccount(raw: Record<string, unknown> | string): Record<string, unknown> {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("the Vertex service-account key is not JSON");
    }
  }
  if (typeof parsed !== "object" || parsed === null || (parsed as { type?: unknown }).type !== "service_account") {
    throw new Error("the Vertex service-account key is not a service_account key");
  }
  return parsed as Record<string, unknown>;
}

export function createVertexClient(opts: VertexOptions = {}): GenerateClient {
  const raw = opts.credentials ?? env("GOOGLE_VERTEX_SA_JSON");
  if (!raw) throw new Error("no Vertex credentials: pass the service-account key or set GOOGLE_VERTEX_SA_JSON");
  const options: GoogleGenAIOptions = {
    vertexai: true,
    project: opts.project ?? env("VERTEX_PROJECT") ?? DEFAULT_VERTEX_PROJECT,
    location: opts.location ?? env("VERTEX_LOCATION") ?? DEFAULT_VERTEX_LOCATION,
    googleAuthOptions: { credentials: parseServiceAccount(raw), scopes: ["https://www.googleapis.com/auth/cloud-platform"] },
  };
  return opts.sdk ? opts.sdk(options) : new GoogleGenAI(options);
}

/** A client whose key is read from a secret through the kernel's secrets door. */
export async function vertexClientFromSecret(secretId: string, opts: Omit<VertexOptions, "credentials"> = {}): Promise<GenerateClient> {
  return createVertexClient({ ...opts, credentials: await secretString(secretId) });
}
