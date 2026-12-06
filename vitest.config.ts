import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    env: {
      NODE_ENV: "test",
      JWT_SECRET: "test-secret",
      ALLOWED_ORIGINS: "http://localhost:5173,http://localhost:3000",
      AUTH_RATE_LIMIT_MAX: "10",
      CLOUDINARY_CLOUD_NAME: "test-cloud",
      CLOUDINARY_API_KEY: "test-key",
      CLOUDINARY_API_SECRET: "test-secret",
    },
  },
});
