import request from "supertest";

vi.mock("../prisma/client.ts", () => ({ default: {} }));

import app from "../app.ts";

describe("auth rate limit", () => {
  it("allows exactly 10 requests and rejects the 11th with 429", async () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      const res = await request(app).post("/auth/login").send({});
      expect(res.status, `request ${attempt}`).not.toBe(429);
    }

    const res = await request(app).post("/auth/login").send({});
    expect(res.status).toBe(429);
    expect(res.body).toEqual({
      error: "Too many requests, please try again later",
    });
  });

  it("does not limit traffic outside /auth", async () => {
    const res = await request(app).get("/no-such-route");

    expect(res.status).toBe(404);
  });
});
