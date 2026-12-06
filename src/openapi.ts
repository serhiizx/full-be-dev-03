import {
  extendZodWithOpenApi,
  OpenApiGeneratorV3,
  OpenAPIRegistry,
} from "@asteasolutions/zod-to-openapi";
import { z } from "zod";
import type { ZodType } from "zod";

extendZodWithOpenApi(z);

export const registry = new OpenAPIRegistry();

registry.registerComponent("securitySchemes", "bearerAuth", {
  type: "http",
  scheme: "bearer",
  bearerFormat: "JWT",
});

export const bearerSecurity: Record<string, string[]>[] = [{ bearerAuth: [] }];

export const errorSchema = z
  .object({ error: z.string().openapi({ example: "Unauthorized" }) })
  .openapi("Error");

export const validationErrorSchema = z
  .object({
    error: z.string().openapi({ example: "Validation failed" }),
    details: z.record(z.string(), z.array(z.string())).openapi({
      example: { body: ["title: Too small: expected string to have >=5 characters"] },
    }),
  })
  .openapi("ValidationError");

export function jsonBody(schema: ZodType) {
  return { required: true, content: { "application/json": { schema } } };
}

export function multipartBody(schema: ZodType) {
  return { required: true, content: { "multipart/form-data": { schema } } };
}

export function jsonResponse(description: string, schema: ZodType) {
  return { description, content: { "application/json": { schema } } };
}

export function errorResponse(description: string) {
  return jsonResponse(description, errorSchema);
}

export const validationFailed = jsonResponse(
  "Validation failed",
  validationErrorSchema,
);

export const tooManyRequests = errorResponse("Too many requests");

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: "3.0.0",
    info: {
      title: "Announcements API",
      version: "1.0.0",
      description: "REST API for an announcements board with JWT authentication",
    },
    servers: [{ url: `http://localhost:${process.env.PORT || 3000}` }],
  });
}
