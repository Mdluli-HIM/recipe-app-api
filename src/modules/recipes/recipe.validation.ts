import { z } from "zod";

const ingredientSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().positive().optional().nullable(),
  unit: z.string().optional().nullable(),
  note: z.string().optional().nullable(),
  position: z.number().int().min(0),
  isOptional: z.boolean().optional().default(false),
});

const stepSchema = z.object({
  position: z.number().int().min(0),
  instruction: z.string().min(1),
  timerMinutes: z.number().int().positive().optional().nullable(),
});

const imageSchema = z.object({
  url: z.string().url(),
  altText: z.string().optional().nullable(),
  position: z.number().int().min(0).optional().default(0),
  isCover: z.boolean().optional().default(false),
});

export const createRecipeSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).optional().nullable(),

  mealType: z.string().max(60).optional().nullable(),
  cuisine: z.string().max(80).optional().nullable(),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),

  prepTimeMinutes: z.number().int().positive().optional().nullable(),
  cookTimeMinutes: z.number().int().positive().optional().nullable(),
  servings: z.number().int().positive().default(1),

  visibility: z
    .enum(["PRIVATE", "UNLISTED", "PUBLIC"])
    .optional()
    .default("PRIVATE"),
  sourceType: z
    .enum([
      "MANUAL",
      "TEXT_IMPORT",
      "WEBSITE_LINK",
      "YOUTUBE_LINK",
      "OTHER_LINK",
    ])
    .optional()
    .default("MANUAL"),
  sourceUrl: z.string().url().optional().nullable(),
  originalText: z.string().optional().nullable(),

  tags: z.array(z.string().min(1).max(40)).optional().default([]),

  ingredients: z.array(ingredientSchema).default([]),
  steps: z.array(stepSchema).default([]),
  images: z.array(imageSchema).optional().default([]),
});

export const updateRecipeSchema = createRecipeSchema.partial();

export const recipeIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const imageIdParamSchema = z.object({
  id: z.string().uuid(),
  imageId: z.string().uuid(),
});

export const saveRecipeSchema = z.object({
  shareToken: z.string().optional(),
});
