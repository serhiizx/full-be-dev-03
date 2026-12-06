import pino from "pino";

export const redactPaths = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
];

const logger =
  process.env.NODE_ENV === "test"
    ? pino({ level: "silent", redact: redactPaths })
    : pino({
        level: "info",
        redact: redactPaths,
        transport: { target: "pino-pretty" },
      });

export default logger;
