import { Router, type IRouter, Request, Response } from "express";
import multer from "multer";
import path from "path";
import { randomUUID } from "crypto";
import fs from "fs";

export const uploadRouter: IRouter = Router();

// ── Disk storage — saved to <project-root>/uploads/ ───────────────────────────
const UPLOADS_DIR = path.join(process.cwd(), "uploads");

// Ensure directory exists at startup
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    cb(null, `${randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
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
// Returns: { url: "http://api-host/uploads/<filename>" }
uploadRouter.post("/logo", upload.single("logo"), (req: Request, res: Response) => {
  if (!req.file) {
    res.status(400).json({
      success: false,
      error: { code: "NO_FILE", message: "No logo file provided" },
    });
    return;
  }

  const baseUrl =
    process.env.API_PUBLIC_URL ??
    `http://localhost:${process.env.API_PORT ?? "4000"}`;

  const url = `${baseUrl}/uploads/${req.file.filename}`;

  res.status(201).json({ success: true, data: { url } });
});
