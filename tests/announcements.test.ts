import { existsSync } from "node:fs";
import request from "supertest";

const prismaMock = vi.hoisted(() => ({
  announcement: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
}));
const uploadMock = vi.hoisted(() => vi.fn());

vi.mock("../prisma/client.ts", () => ({ default: prismaMock }));
vi.mock("cloudinary", () => ({
  v2: { config: vi.fn(), uploader: { upload: uploadMock } },
}));

import app from "../app.ts";
import { signTokenPair } from "../src/utils/tokens.ts";

const IMAGE_URL =
  "https://res.cloudinary.com/demo/image/upload/v1/announcements/abc123.jpg";
const token = signTokenPair(1).accessToken;
const user = {
  id: 1,
  username: "ivan_petrenko",
  email: "ivan@example.com",
  name: "Іван",
};
const stored = {
  id: 1,
  title: "Продам велосипед",
  description: "Гірський велосипед, 21 швидкість",
  price: 8500,
  category: "sale",
  imageUrl: null as string | null,
  createdAt: "2025-03-02T10:00:00.000Z",
  updatedAt: "2025-03-02T10:00:00.000Z",
  user,
};
const png = { filename: "photo.png", contentType: "image/png" };

function createRequest() {
  return request(app)
    .post("/announcements")
    .set("Authorization", `Bearer ${token}`)
    .field("title", stored.title)
    .field("description", stored.description)
    .field("price", "8500")
    .field("category", "sale");
}

beforeEach(() => {
  vi.resetAllMocks();
  prismaMock.announcement.create.mockImplementation(
    async ({ data }: { data: { imageUrl?: string } }) => ({
      ...stored,
      imageUrl: data.imageUrl ?? null,
    }),
  );
  prismaMock.announcement.update.mockImplementation(
    async ({ data }: { data: { imageUrl?: string } }) => ({
      ...stored,
      imageUrl: data.imageUrl ?? null,
    }),
  );
});

describe("POST /announcements", () => {
  it("uploads the photo, stores its URL and removes the temp file", async () => {
    let existedDuringUpload = false;
    uploadMock.mockImplementation(async (path: string) => {
      existedDuringUpload = existsSync(path);
      return { secure_url: IMAGE_URL };
    });

    const res = await createRequest().attach(
      "image",
      Buffer.from("fake image bytes"),
      png,
    );

    expect(res.status).toBe(201);
    expect(res.body.imageUrl).toBe(IMAGE_URL);
    expect(res.body.user).toEqual(user);

    const [tempPath, options] = uploadMock.mock.calls[0];
    expect(tempPath).toMatch(/^uploads[\\/]/);
    expect(options).toEqual({ folder: "announcements" });
    expect(existedDuringUpload).toBe(true);
    expect(existsSync(tempPath)).toBe(false);

    expect(prismaMock.announcement.create.mock.calls[0][0].data).toEqual({
      title: stored.title,
      description: stored.description,
      price: 8500,
      category: "sale",
      imageUrl: IMAGE_URL,
      userId: 1,
    });
  });

  it("removes the temp file when the upload fails", async () => {
    let tempPath = "";
    uploadMock.mockImplementation(async (path: string) => {
      tempPath = path;
      throw new Error("cloudinary down");
    });

    const res = await createRequest().attach(
      "image",
      Buffer.from("fake image bytes"),
      png,
    );

    expect(res.status).toBe(500);
    expect(tempPath).not.toBe("");
    expect(existsSync(tempPath)).toBe(false);
    expect(prismaMock.announcement.create).not.toHaveBeenCalled();
  });

  it("creates an announcement without a photo", async () => {
    const res = await createRequest();

    expect(res.status).toBe(201);
    expect(res.body.imageUrl).toBeNull();
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("rejects a JSON body with 415", async () => {
    const res = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: stored.title });

    expect(res.status).toBe(415);
    expect(res.body).toEqual({
      error: "Content-Type must be multipart/form-data",
    });
  });

  it("rejects a file that is not an image with 400", async () => {
    const res = await createRequest().attach("image", Buffer.from("hello"), {
      filename: "notes.txt",
      contentType: "text/plain",
    });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "Validation failed",
      details: { body: ["image: Only image files are allowed"] },
    });
    expect(uploadMock).not.toHaveBeenCalled();
    expect(prismaMock.announcement.create).not.toHaveBeenCalled();
  });
});

describe("PATCH /announcements/:id", () => {
  it("accepts a photo without other fields", async () => {
    prismaMock.announcement.findUnique.mockResolvedValue({ userId: 1 });
    uploadMock.mockResolvedValue({ secure_url: IMAGE_URL });

    const res = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .attach("image", Buffer.from("fake image bytes"), png);

    expect(res.status).toBe(200);
    expect(res.body.imageUrl).toBe(IMAGE_URL);
    expect(prismaMock.announcement.update.mock.calls[0][0].data).toEqual({
      imageUrl: IMAGE_URL,
    });
  });

  it("keeps imageUrl untouched when no photo is sent", async () => {
    prismaMock.announcement.findUnique.mockResolvedValue({ userId: 1 });

    const res = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .field("title", "Новий заголовок");

    expect(res.status).toBe(200);
    const { data } = prismaMock.announcement.update.mock.calls[0][0];
    expect(data).toEqual({ title: "Новий заголовок" });
    expect(data).not.toHaveProperty("imageUrl");
    expect(uploadMock).not.toHaveBeenCalled();
  });

  it("rejects a form with no fields and no photo with 400", async () => {
    const res = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .set("Content-Type", "multipart/form-data; boundary=empty")
      .send("--empty--\r\n");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "Validation failed",
      details: { body: ["At least one field is required"] },
    });
  });

  it("does not upload a photo for a foreign announcement", async () => {
    prismaMock.announcement.findUnique.mockResolvedValue({ userId: 2 });

    const res = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .attach("image", Buffer.from("fake image bytes"), png);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Access denied" });
    expect(uploadMock).not.toHaveBeenCalled();
  });
});
