import "../openapi.ts";
import { z } from "zod";

export const registerSchema = z
  .object({
    username: z.string().min(3).max(30).openapi({ example: "ivan_petrenko" }),
    email: z.email().openapi({ example: "ivan@example.com" }),
    password: z.string().min(6).openapi({ example: "secret123" }),
    name: z.string().min(2).openapi({ example: "Іван" }),
  })
  .openapi("RegisterInput");

export const loginSchema = z
  .object({
    username: z.string().min(1).openapi({ example: "ivan_petrenko" }),
    password: z.string().min(1).openapi({ example: "secret123" }),
  })
  .openapi("LoginInput");

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(1).openapi({ example: "eyJhbGci..." }),
  })
  .openapi("RefreshInput");

const publicUserFields = {
  id: z.number().int().openapi({ example: 1 }),
  username: z.string().openapi({ example: "ivan_petrenko" }),
  email: z.string().openapi({ example: "ivan@example.com" }),
  name: z.string().openapi({ example: "Іван" }),
};

const tokenFields = {
  accessToken: z.string().openapi({ example: "eyJhbGci..." }),
  refreshToken: z.string().openapi({ example: "eyJhbGci..." }),
};

export const publicUserSchema = z.object(publicUserFields).openapi("User");

export const tokensSchema = z.object(tokenFields).openapi("Tokens");

export const authResponseSchema = z
  .object({ user: publicUserSchema, ...tokenFields })
  .openapi("AuthResponse");

export const profileSchema = z
  .object({
    ...publicUserFields,
    createdAt: z.string().openapi({ example: "2025-01-10T12:00:00.000Z" }),
  })
  .openapi("Profile");

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
