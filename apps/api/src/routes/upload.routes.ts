import { Router, type IRouter, Request, Response } from "express";
import multer from "multer";
import path from "path";
import { randomUUID } from "crypto";
import fs from "fs";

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
  const filename = `${randomUUID()}${ext}`;

  // ── Cloudflare R2 path ───────────────────────────────────────────────────
  const r2AccountId = process.env.R2_ACCOUNT_ID;
  const r2ApiToken = process.env.R2_API_TOKEN;
  const r2Bucket = process.env.R2_BUCKET_NAME;
  const r2PublicUrl = process.env.R2_PUBLIC_URL?.replace(/\/$/, "");

  if (r2AccountId && r2ApiToken && r2Bucket && r2PublicUrl) {
    try {
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${r2AccountId}/r2/buckets/${r2Bucket}/objects/${filename}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${r2ApiToken}`,
            "Content-Type": req.file.mimetype,
          },
          body: req.file.buffer,
        }
      );

      if (!cfRes.ok) {
        const err = await cfRes.text();
        console.error("[upload] R2 upload failed:", cfRes.status, err);
        res.status(502).json({
          success: false,
          error: { code: "UPLOAD_FAILED", message: "Logo upload to storage failed" },
        });
        return;
      }

      res.status(201).json({ success: true, data: { url: `${r2PublicUrl}/${filename}` } });
      return;
    } catch (err) {
      console.error("[upload] R2 error:", err);
      res.status(502).json({
        success: false,
        error: { code: "UPLOAD_FAILED", message: "Logo upload failed" },
      });
      return;
    }
  }

  // ── Local disk fallback (dev / Railway without R2 configured) ────────────
  const UPLOADS_DIR = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  fs.writeFileSync(path.join(UPLOADS_DIR, filename), req.file.buffer);

  const baseUrl =
    process.env.API_PUBLIC_URL ??
    `http://localhost:${process.env.API_PORT ?? "4000"}`;

  res.status(201).json({ success: true, data: { url: `${baseUrl}/uploads/${filename}` } });
});
