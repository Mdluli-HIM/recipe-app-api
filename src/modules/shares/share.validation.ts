import { z } from "zod";

export const createShareParamSchema = z.object({
  id: z.string().uuid(),
});

export const shareTokenParamSchema = z.object({
  shareToken: z.string().min(4),
});

export const createShareSchema = z.object({
  makeUnlisted: z.boolean().optional().default(true),
  expiresAt: z.string().datetime().optional().nullable(),
});
