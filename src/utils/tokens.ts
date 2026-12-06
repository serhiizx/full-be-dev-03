import "dotenv/config";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

export type TokenType = "access" | "refresh";

export type TokenPair = { accessToken: string; refreshToken: string };

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const JWT_SECRET = requireEnv("JWT_SECRET");

export function signTokenPair(userId: number): TokenPair {
  const subject = String(userId);
  const accessToken = jwt.sign({ type: "access" }, JWT_SECRET, {
    subject,
    expiresIn: "15m",
  });
  const refreshToken = jwt.sign({ type: "refresh" }, JWT_SECRET, {
    subject,
    expiresIn: "7d",
    jwtid: randomUUID(),
  });
  return { accessToken, refreshToken };
}

export function verifyToken(token: string, type: TokenType): number | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (typeof payload === "string" || payload.type !== type) return null;
    const userId = Number(payload.sub);
    return Number.isInteger(userId) ? userId : null;
  } catch {
    return null;
  }
}
