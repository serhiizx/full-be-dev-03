import bcrypt from "bcrypt";
import type { Request, Response } from "express";
import prisma from "../../prisma/client.ts";
import logger from "../logger.ts";
import { signTokenPair, verifyToken } from "../utils/tokens.ts";
import { publicUserSelect } from "../utils/user.ts";
import type {
  LoginInput,
  RefreshInput,
  RegisterInput,
} from "../validators/auth.validator.ts";

async function issueTokens(userId: number) {
  const tokens = signTokenPair(userId);
  await prisma.refreshToken.create({
    data: { token: tokens.refreshToken, userId },
  });
  return tokens;
}

export async function register(req: Request, res: Response) {
  const { username, email, password, name } = req.body as RegisterInput;

  const existing = await prisma.user.findFirst({
    where: { OR: [{ username }, { email }] },
    select: { id: true },
  });
  if (existing) {
    res.status(409).json({ error: "Username or email already taken" });
    return;
  }

  const user = await prisma.user.create({
    data: { username, email, name, password: await bcrypt.hash(password, 10) },
    select: publicUserSelect,
  });
  const tokens = await issueTokens(user.id);
  logger.info({ userId: user.id }, "User registered");

  res.status(201).json({ user, ...tokens });
}

export async function login(req: Request, res: Response) {
  const { username, password } = req.body as LoginInput;

  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  await prisma.refreshToken.deleteMany({ where: { userId: user.id } });
  const tokens = await issueTokens(user.id);
  logger.info({ userId: user.id }, "User logged in");

  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      name: user.name,
    },
    ...tokens,
  });
}

export async function refresh(req: Request, res: Response) {
  const { refreshToken } = req.body as RefreshInput;

  const userId = verifyToken(refreshToken, "refresh");
  const deleted =
    userId === null
      ? { count: 0 }
      : await prisma.refreshToken.deleteMany({
          where: { token: refreshToken, userId },
        });
  if (userId === null || deleted.count === 0) {
    res.status(401).json({ error: "Invalid refresh token" });
    return;
  }

  res.json(await issueTokens(userId));
}

export async function logout(req: Request, res: Response) {
  await prisma.refreshToken.deleteMany({ where: { userId: req.user!.sub } });
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.sub },
    select: { ...publicUserSelect, createdAt: true },
  });
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  res.json(user);
}
