import bcrypt from "bcrypt";
import request from "supertest";

const prismaMock = vi.hoisted(() => ({
  user: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  refreshToken: { create: vi.fn(), deleteMany: vi.fn() },
}));

vi.mock("../prisma/client.ts", () => ({ default: prismaMock }));

import app from "../app.ts";
import logger from "../src/logger.ts";
import { signTokenPair, verifyToken } from "../src/utils/tokens.ts";

const anna = {
  id: 1,
  username: "anna",
  email: "anna@example.com",
  name: "Анна",
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("tokens", () => {
  it("signs a pair that verifies with the matching type", () => {
    const { accessToken, refreshToken } = signTokenPair(42);

    expect(verifyToken(accessToken, "access")).toBe(42);
    expect(verifyToken(refreshToken, "refresh")).toBe(42);
  });

  it("rejects a refresh token where an access token is expected", () => {
    const { refreshToken } = signTokenPair(42);

    expect(verifyToken(refreshToken, "access")).toBeNull();
    expect(verifyToken("not-a-token", "access")).toBeNull();
  });
});

describe("password hashing", () => {
  it("matches the right password and rejects a wrong one", async () => {
    const hash = await bcrypt.hash("secret123", 4);

    expect(hash).not.toBe("secret123");
    expect(await bcrypt.compare("secret123", hash)).toBe(true);
    expect(await bcrypt.compare("wrong-password", hash)).toBe(false);
  });
});

describe("POST /auth/register", () => {
  it("returns 201 with the user and a token pair", async () => {
    const info = vi.spyOn(logger, "info");
    prismaMock.user.findFirst.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue(anna);
    prismaMock.refreshToken.create.mockResolvedValue({});

    const res = await request(app).post("/auth/register").send({
      username: anna.username,
      email: anna.email,
      password: "secret123",
      name: anna.name,
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual(anna);
    expect(res.body.user).not.toHaveProperty("password");
    expect(verifyToken(res.body.accessToken, "access")).toBe(1);
    expect(verifyToken(res.body.refreshToken, "refresh")).toBe(1);

    const stored = prismaMock.user.create.mock.calls[0][0].data.password;
    expect(stored).not.toBe("secret123");
    expect(await bcrypt.compare("secret123", stored)).toBe(true);
    expect(info).toHaveBeenCalledWith({ userId: 1 }, "User registered");
  });
});

describe("POST /auth/login", () => {
  it("returns the user and a token pair and logs the event", async () => {
    const info = vi.spyOn(logger, "info");
    prismaMock.user.findUnique.mockResolvedValue({
      ...anna,
      password: await bcrypt.hash("secret123", 4),
    });
    prismaMock.refreshToken.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.refreshToken.create.mockResolvedValue({});

    const res = await request(app)
      .post("/auth/login")
      .send({ username: anna.username, password: "secret123" });

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(anna);
    expect(res.body.user).not.toHaveProperty("password");
    expect(verifyToken(res.body.accessToken, "access")).toBe(1);
    expect(verifyToken(res.body.refreshToken, "refresh")).toBe(1);
    expect(info).toHaveBeenCalledWith({ userId: 1 }, "User logged in");
  });

  it("returns 401 for a wrong password", async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      ...anna,
      password: await bcrypt.hash("secret123", 4),
    });

    const res = await request(app)
      .post("/auth/login")
      .send({ username: anna.username, password: "wrong-password" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid credentials" });
    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled();
  });
});
