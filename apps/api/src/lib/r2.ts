// Cloudflare R2 presigned URL helper
// Full implementation wired in Phase 8. Stub exported here so imports resolve.

export async function getPresignedUploadUrl(
  _key: string,
  _contentType: string
): Promise<string> {
  throw new Error("R2 not configured — set R2_* env variables");
}
