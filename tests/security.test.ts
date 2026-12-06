import request from "supertest";

const logLines = vi.hoisted(() => [] as string[]);

vi.mock("../prisma/client.ts", () => ({ default: {} }));
vi.mock("../src/logger.ts", async () => {
  const { default: pino } = await import("pino");
  const { Writable } = await import("node:stream");
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      logLines.push(chunk.toString());
      callback();
    },
  });
  return { default: pino({ level: "info" }, stream), redactPaths: [] };
});

import app from "../app.ts";

describe("helmet", () => {
  it("sets security headers and hides x-powered-by", async () => {
    const res = await request(app).get("/no-such-route");

    expect(res.status).toBe(404);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["content-security-policy"]).toBeDefined();
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("CORS", () => {
  it("allows an origin from ALLOWED_ORIGINS", async () => {
    const res = await request(app)
      .get("/no-such-route")
      .set("Origin", "http://localhost:5173");

    expect(res.status).toBe(404);
    expect(res.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
  });

  it("rejects an origin that is not listed", async () => {
    const res = await request(app)
      .get("/no-such-route")
      .set("Origin", "http://evil.example");

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "Not allowed by CORS" });
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("lets a request without an Origin header through", async () => {
    const res = await request(app).get("/no-such-route");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it("answers a preflight request from an allowed origin", async () => {
    const res = await request(app)
      .options("/announcements")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST");

    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(300);
    expect(res.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173",
    );
  });
});

describe("request logging", () => {
  beforeEach(() => {
    logLines.length = 0;
  });

  it("logs a request rejected by CORS", async () => {
    await request(app)
      .get("/no-such-route")
      .set("Origin", "http://evil.example");

    const entries = logLines.map((line) => JSON.parse(line));
    expect(entries).toContainEqual(
      expect.objectContaining({
        req: expect.objectContaining({ url: "/no-such-route" }),
        res: expect.objectContaining({ statusCode: 403 }),
      }),
    );
  });

  it("logs a preflight request", async () => {
    await request(app)
      .options("/announcements")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST");

    const entries = logLines.map((line) => JSON.parse(line));
    expect(entries).toContainEqual(
      expect.objectContaining({
        req: expect.objectContaining({ method: "OPTIONS" }),
        res: expect.objectContaining({ statusCode: 204 }),
      }),
    );
  });
});
