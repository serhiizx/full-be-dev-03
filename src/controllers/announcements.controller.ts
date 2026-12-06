import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.ts";
import prisma from "../../prisma/client.ts";
import logger from "../logger.ts";
import { uploadToCloudinary } from "../utils/cloudinary.ts";
import { publicUserSelect } from "../utils/user.ts";
import type {
  CreateAnnouncementInput,
  IdParams,
  ListQuery,
  UpdateAnnouncementInput,
} from "../validators/announcements.validator.ts";

const PER_PAGE = 10;

const announcementSelect = {
  id: true,
  title: true,
  description: true,
  price: true,
  category: true,
  imageUrl: true,
  createdAt: true,
  updatedAt: true,
  user: { select: publicUserSelect },
} satisfies Prisma.AnnouncementSelect;

async function ensureOwner(id: number, req: Request, res: Response) {
  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: { userId: true },
  });

  if (!announcement) {
    res.status(404).json({ error: "Announcement not found" });
    return false;
  }
  if (announcement.userId !== req.user!.sub) {
    res.status(403).json({ error: "Access denied" });
    return false;
  }
  return true;
}

async function storeImage(req: Request): Promise<string | undefined> {
  if (!req.file) return undefined;

  const imageUrl = await uploadToCloudinary(req.file.path);
  logger.info(
    { userId: req.user!.sub, imageUrl },
    "Announcement image uploaded",
  );
  return imageUrl;
}

export async function list(_req: Request, res: Response) {
  const { search, sort, page } = res.locals.query as ListQuery;

  const where: Prisma.AnnouncementWhereInput = search
    ? { title: { contains: search, mode: "insensitive" } }
    : {};

  const [data, total] = await Promise.all([
    prisma.announcement.findMany({
      where,
      orderBy: { createdAt: sort === "oldest" ? "asc" : "desc" },
      skip: (page - 1) * PER_PAGE,
      take: PER_PAGE,
      select: announcementSelect,
    }),
    prisma.announcement.count({ where }),
  ]);

  res.json({
    data,
    pagination: {
      total,
      page,
      totalPages: Math.ceil(total / PER_PAGE),
      perPage: PER_PAGE,
    },
  });
}

export async function getById(_req: Request, res: Response) {
  const { id } = res.locals.params as IdParams;

  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: announcementSelect,
  });
  if (!announcement) {
    res.status(404).json({ error: "Announcement not found" });
    return;
  }

  res.json(announcement);
}

export async function create(req: Request, res: Response) {
  const data = req.body as CreateAnnouncementInput;
  const imageUrl = await storeImage(req);

  const announcement = await prisma.announcement.create({
    data: { ...data, ...(imageUrl && { imageUrl }), userId: req.user!.sub },
    select: announcementSelect,
  });
  logger.info(
    { userId: req.user!.sub, announcementId: announcement.id },
    "Announcement created",
  );

  res.status(201).json(announcement);
}

export async function update(req: Request, res: Response) {
  const { id } = res.locals.params as IdParams;
  const data = req.body as UpdateAnnouncementInput;

  if (Object.keys(data).length === 0 && !req.file) {
    res.status(400).json({
      error: "Validation failed",
      details: { body: ["At least one field is required"] },
    });
    return;
  }
  if (!(await ensureOwner(id, req, res))) return;

  const imageUrl = await storeImage(req);

  const announcement = await prisma.announcement.update({
    where: { id },
    data: { ...data, ...(imageUrl && { imageUrl }) },
    select: announcementSelect,
  });

  res.json(announcement);
}

export async function remove(req: Request, res: Response) {
  const { id } = res.locals.params as IdParams;
  if (!(await ensureOwner(id, req, res))) return;

  await prisma.announcement.delete({ where: { id } });
  res.status(204).end();
}
