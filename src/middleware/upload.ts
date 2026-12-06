import { unlink } from "node:fs/promises";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const upload = multer({
  dest: "uploads/",
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter(_req, file, callback) {
    if (file.mimetype.startsWith("image/")) {
      callback(null, true);
      return;
    }
    callback(new Error("image: Only image files are allowed"));
  },
}).single("image");

export function uploadImage(req: Request, res: Response, next: NextFunction) {
  if (!req.headers["content-type"]?.startsWith("multipart/form-data")) {
    res.status(415).json({ error: "Content-Type must be multipart/form-data" });
    return;
  }

  // Removes the temp file when the request ends before the Cloudinary upload,
  // for example on a validation error. After an upload the file is already gone.
  res.on("close", () => {
    if (req.file) unlink(req.file.path).catch(() => {});
  });

  upload(req, res, (err: unknown) => {
    if (err) {
      const message = err instanceof Error ? err.message : "Invalid upload";
      res
        .status(400)
        .json({ error: "Validation failed", details: { body: [message] } });
      return;
    }

    req.body = { ...req.body };
    next();
  });
}
