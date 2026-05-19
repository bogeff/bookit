import { Router, type IRouter, Request, Response } from "express";
import multer from "multer";
import path from "path";
import { randomUUID } from "crypto";
import fs from "fs";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

export const uploadRouter: IRouter = Router();

// Always keep files in memory — we decide where to persist after inspection
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Only JPEG, PNG, WebP, and GIF images are allowed"));
    }
  },
});

// ── POST /api/v1/public/upload/logo ──────────────────────────────────────────
// Accepts: multipart/form-data  { logo: <image file> }
// Returns: { url: "<public-url>" }
// When R2 env vars are configured uploads go to Cloudflare R2 (persistent).
// Without them it falls back to local disk (ephemeral on Railway — dev only).
uploadRouter.post("/logo", upload.single("logo"), async (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({
      success: false,
      error: { code: "NO_FILE", message: "No logo file provided" },
    });
    return;
  }

  const ext = path.extname(req.file.originalname).toLowerCase() || ".jpg";
  const filename = `logos/${randomUUID()}${ext}`;

  // ── Cloudflare R2 via S3-compatible API ──────────────────────────────────
  const r2AccountId = process.env.R2_ACCOUNT_ID;
  const r2AccessKeyId = process.env.R2_ACCESS_KEY_ID;
  const r2SecretKey = process.env.R2_SECRET_ACCESS_KEY;
  const r2Bucket = process.env.R2_BUCKET_NAME;
  const r2PublicUrl = process.env.R2_PUBLIC_URL?.replace(/\/$/, "");

  if (r2AccountId && r2AccessKeyId && r2SecretKey && r2Bucket && r2PublicUrl) {
    try {
      const s3 = new S3Client({
        region: "auto",
        endpoint: `https://${r2AccountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: r2AccessKeyId,
          secretAccessKey: r2SecretKey,
        },
      });

      await s3.send(
        new PutObjectCommand({
          Bucket: r2Bucket,
          Key: filename,
          Body: req.file.buffer,
          ContentType: req.file.mimetype,
        })
      );

      res.status(201).json({ success: true, data: { url: `${r2PublicUrl}/${filename}` } });
      return;
    } catch (err) {
      console.error("[upload] R2 error:", err);
      res.status(502).json({
        success: false,
        error: { code: "UPLOAD_FAILED", message: "Logo upload to storage failed" },
      });
      return;
    }
  }

  // ── Local disk fallback (dev / without R2 configured) ─────────────────────
  const UPLOADS_DIR = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const localFilename = path.basename(filename);
  fs.writeFileSync(path.join(UPLOADS_DIR, localFilename), req.file.buffer);

  const baseUrl =
    process.env.API_BASE_URL ??
    `http://localhost:${process.env.API_PORT ?? "4000"}`;

  res.status(201).json({ success: true, data: { url: `${baseUrl}/uploads/${localFilename}` } });
});
