import slugify from "slugify";
import crypto from "crypto";
import { prisma } from "../../db/prisma";
import { HttpError } from "../../utils/http-error";

export const recipeInclude = {
  owner: {
    select: {
      id: true,
      profile: true,
    },
  },
  images: {
    orderBy: {
      position: "asc" as const,
    },
  },
  ingredients: {
    orderBy: {
      position: "asc" as const,
    },
  },
  steps: {
    orderBy: {
      position: "asc" as const,
    },
  },
  _count: {
    select: {
      savedBy: true,
      likes: true,
    },
  },
};

export async function createUniqueRecipeSlug(title: string) {
  const baseSlug = slugify(title, {
    lower: true,
    strict: true,
    trim: true,
  });

  let slug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;

  while (await prisma.recipe.findUnique({ where: { slug } })) {
    slug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;
  }

  return slug;
}

export async function getAccessibleRecipe(recipeId: string, userId?: string) {
  const recipe = await prisma.recipe.findUnique({
    where: { id: recipeId },
    include: recipeInclude,
  });

  if (!recipe) {
    throw new HttpError(404, "Recipe not found");
  }

  if (recipe.visibility === "PUBLIC" || recipe.visibility === "UNLISTED") {
    return recipe;
  }

  if (userId && recipe.ownerId === userId) {
    return recipe;
  }

  throw new HttpError(403, "You do not have access to this recipe");
}

export function calculateTotalTime(prep?: number | null, cook?: number | null) {
  if (!prep && !cook) return null;
  return (prep ?? 0) + (cook ?? 0);
}
