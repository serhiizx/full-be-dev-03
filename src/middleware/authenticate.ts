import type { NextFunction, Request, Response } from "express";
import { verifyToken } from "../utils/tokens.ts";

declare global {
  namespace Express {
    interface Request {
      user?: { sub: number };
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.headers.authorization ?? "").split(" ");
  const userId =
    scheme === "Bearer" && token ? verifyToken(token, "access") : null;

  if (userId === null) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  req.user = { sub: userId };
  next();
}
