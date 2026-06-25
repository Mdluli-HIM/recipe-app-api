import { z } from "zod";

export const textImportSchema = z.object({
  text: z.string().min(10, "Recipe text is too short"),
});

export const linkImportSchema = z.object({
  url: z.string().url(),
});
