import type { Prisma } from "../../generated/prisma/client.ts";

export const publicUserSelect = {
  id: true,
  username: true,
  email: true,
  name: true,
} satisfies Prisma.UserSelect;
