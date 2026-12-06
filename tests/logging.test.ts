import express from "express";
import { Writable } from "node:stream";
import pino from "pino";
import { pinoHttp } from "pino-http";
import request from "supertest";

import { redactPaths } from "../src/logger.ts";

async function captureLogs(redact?: string[]): Promise<string> {
  let output = "";
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      output += chunk.toString();
      callback();
    },
  });
  const logger = pino({ level: "info", redact }, stream);
  const app = express();
  app.use(pinoHttp({ logger }));
  app.get("/ping", (_req, res) => {
    res.cookie("session", "secret-set-cookie-value").json({ ok: true });
  });

  await request(app)
    .get("/ping")
    .set("Authorization", "Bearer secret-token-value")
    .set("Cookie", "session=secret-cookie-value");
  return output;
}

describe("request logging redaction", () => {
  it("keeps tokens and cookies out of the logs", async () => {
    const output = await captureLogs(redactPaths);

    expect(output).toContain("/ping");
    expect(output).not.toContain("secret-token-value");
    expect(output).not.toContain("secret-cookie-value");
    expect(output).not.toContain("secret-set-cookie-value");
  });

  it("control: without redact the same setup leaks the token", async () => {
    const output = await captureLogs(undefined);

    expect(output).toContain("/ping");
    expect(output).toContain("secret-token-value");
  });
});
