import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { requireAuth, optionalAuth } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";
import {
  createRecipeSchema,
  recipeIdParamSchema,
  saveRecipeSchema,
  updateRecipeSchema,
} from "./recipe.validation";
import {
  calculateTotalTime,
  createUniqueRecipeSlug,
  getAccessibleRecipe,
  recipeInclude,
} from "./recipe.helpers";

export const recipeRoutes = Router();

type SavedRecipeWithRecipe = {
  createdAt: Date;
  recipe: unknown;
};

type SavedRecipeIdOnly = {
  recipeId: string;
};

recipeRoutes.post(
  "/",
  requireAuth,
  validate(createRecipeSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const slug = await createUniqueRecipeSlug(body.title);

    const recipe = await prisma.recipe.create({
      data: {
        ownerId: req.user!.id,
        title: body.title,
        slug,
        description: body.description,
        mealType: body.mealType,
        cuisine: body.cuisine,
        difficulty: body.difficulty,
        prepTimeMinutes: body.prepTimeMinutes,
        cookTimeMinutes: body.cookTimeMinutes,
        totalTimeMinutes: calculateTotalTime(
          body.prepTimeMinutes,
          body.cookTimeMinutes,
        ),
        servings: body.servings,
        visibility: body.visibility,
        sourceType: body.sourceType,
        sourceUrl: body.sourceUrl,
        originalText: body.originalText,
        tags: body.tags,
        ingredients: {
          create: body.ingredients,
        },
        steps: {
          create: body.steps,
        },
        images: {
          create: body.images,
        },
      },
      include: recipeInclude,
    });

    return res.status(201).json({
      message: "Recipe created",
      recipe,
    });
  }),
);

recipeRoutes.get(
  "/mine",
  requireAuth,
  asyncHandler(async (req, res) => {
    const recipes = await prisma.recipe.findMany({
      where: {
        ownerId: req.user!.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: recipeInclude,
    });

    return res.json({ recipes });
  }),
);

recipeRoutes.get(
  "/saved",
  requireAuth,
  asyncHandler(async (req, res) => {
    const savedRecipes = await prisma.savedRecipe.findMany({
      where: {
        userId: req.user!.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        recipe: {
          include: recipeInclude,
        },
      },
    });

    return res.json({
      recipes: savedRecipes.map((item: SavedRecipeWithRecipe) => ({
        savedAt: item.createdAt,
        recipe: item.recipe,
      })),
    });
  }),
);

recipeRoutes.get(
  "/public",
  asyncHandler(async (_req, res) => {
    const recipes = await prisma.recipe.findMany({
      where: {
        visibility: "PUBLIC",
      },
      orderBy: {
        createdAt: "desc",
      },
      include: recipeInclude,
    });

    return res.json({ recipes });
  }),
);

recipeRoutes.get(
  "/search",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? "").trim();

    if (!q) {
      return res.json({ recipes: [] });
    }

    const savedIds = req.user
      ? (
          await prisma.savedRecipe.findMany({
            where: { userId: req.user.id },
            select: { recipeId: true },
          })
        ).map((item: SavedRecipeIdOnly) => item.recipeId)
      : [];

    const recipes = await prisma.recipe.findMany({
      where: {
        AND: [
          {
            OR: [
              { visibility: "PUBLIC" },
              ...(req.user ? [{ ownerId: req.user.id }] : []),
              ...(savedIds.length > 0 ? [{ id: { in: savedIds } }] : []),
            ],
          },
          {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { description: { contains: q, mode: "insensitive" } },
              { mealType: { contains: q, mode: "insensitive" } },
              { cuisine: { contains: q, mode: "insensitive" } },
              {
                ingredients: {
                  some: {
                    name: { contains: q, mode: "insensitive" },
                  },
                },
              },
            ],
          },
        ],
      },
      orderBy: {
        createdAt: "desc",
      },
      include: recipeInclude,
    });

    return res.json({ recipes });
  }),
);

recipeRoutes.get(
  "/:id",
  optionalAuth,
  validate(recipeIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);
    const recipe = await getAccessibleRecipe(recipeId, req.user?.id);

    return res.json({ recipe });
  }),
);

recipeRoutes.patch(
  "/:id",
  requireAuth,
  validate(recipeIdParamSchema, "params"),
  validate(updateRecipeSchema),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);

    const existing = await prisma.recipe.findUnique({
      where: { id: recipeId },
    });

    if (!existing) {
      throw new HttpError(404, "Recipe not found");
    }

    if (existing.ownerId !== req.user!.id) {
      throw new HttpError(403, "Only the recipe owner can update this recipe");
    }

    const body = req.body;

    const recipe = await prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        if (body.ingredients) {
          await tx.recipeIngredient.deleteMany({
            where: { recipeId: existing.id },
          });
        }

        if (body.steps) {
          await tx.recipeStep.deleteMany({
            where: { recipeId: existing.id },
          });
        }

        if (body.images) {
          await tx.recipeImage.deleteMany({
            where: { recipeId: existing.id },
          });
        }

        return tx.recipe.update({
          where: { id: existing.id },
          data: {
            title: body.title,
            description: body.description,
            mealType: body.mealType,
            cuisine: body.cuisine,
            difficulty: body.difficulty,
            prepTimeMinutes: body.prepTimeMinutes,
            cookTimeMinutes: body.cookTimeMinutes,
            totalTimeMinutes:
              body.prepTimeMinutes !== undefined ||
              body.cookTimeMinutes !== undefined
                ? calculateTotalTime(
                    body.prepTimeMinutes ?? existing.prepTimeMinutes,
                    body.cookTimeMinutes ?? existing.cookTimeMinutes,
                  )
                : undefined,
            servings: body.servings,
            visibility: body.visibility,
            sourceType: body.sourceType,
            sourceUrl: body.sourceUrl,
            originalText: body.originalText,
            tags: body.tags,
            ingredients: body.ingredients
              ? {
                  create: body.ingredients,
                }
              : undefined,
            steps: body.steps
              ? {
                  create: body.steps,
                }
              : undefined,
            images: body.images
              ? {
                  create: body.images,
                }
              : undefined,
          },
          include: recipeInclude,
        });
      },
    );

    return res.json({
      message: "Recipe updated",
      recipe,
    });
  }),
);

recipeRoutes.delete(
  "/:id",
  requireAuth,
  validate(recipeIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);

    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
    });

    if (!recipe) {
      throw new HttpError(404, "Recipe not found");
    }

    if (recipe.ownerId !== req.user!.id) {
      throw new HttpError(403, "Only the recipe owner can delete this recipe");
    }

    await prisma.recipe.delete({
      where: { id: recipe.id },
    });

    return res.json({
      message: "Recipe deleted",
    });
  }),
);

recipeRoutes.post(
  "/:id/save",
  requireAuth,
  validate(recipeIdParamSchema, "params"),
  validate(saveRecipeSchema),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);
    const recipe = await getAccessibleRecipe(recipeId, req.user!.id);

    if (recipe.ownerId === req.user!.id) {
      throw new HttpError(400, "You cannot save your own recipe");
    }

    let savedFromShareId: string | undefined;

    if (req.body.shareToken) {
      const share = await prisma.recipeShare.findUnique({
        where: { shareToken: req.body.shareToken },
      });

      if (share && share.recipeId === recipe.id) {
        savedFromShareId = share.id;
      }
    }

    const saved = await prisma.savedRecipe.upsert({
      where: {
        userId_recipeId: {
          userId: req.user!.id,
          recipeId: recipe.id,
        },
      },
      create: {
        userId: req.user!.id,
        recipeId: recipe.id,
        savedFromShareId,
      },
      update: {
        savedFromShareId,
      },
    });

    if (savedFromShareId) {
      await prisma.recipeShare.update({
        where: { id: savedFromShareId },
        data: {
          saveCount: {
            increment: 1,
          },
        },
      });
    }

    return res.status(201).json({
      message: "Recipe saved",
      saved,
    });
  }),
);

recipeRoutes.delete(
  "/:id/save",
  requireAuth,
  validate(recipeIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);

    await prisma.savedRecipe.deleteMany({
      where: {
        userId: req.user!.id,
        recipeId,
      },
    });

    return res.json({
      message: "Recipe removed from saved recipes",
    });
  }),
);

recipeRoutes.post(
  "/:id/like",
  requireAuth,
  validate(recipeIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);
    const recipe = await getAccessibleRecipe(recipeId, req.user!.id);

    await prisma.recipeLike.upsert({
      where: {
        userId_recipeId: {
          userId: req.user!.id,
          recipeId: recipe.id,
        },
      },
      create: {
        userId: req.user!.id,
        recipeId: recipe.id,
      },
      update: {},
    });

    return res.status(201).json({
      message: "Recipe liked",
    });
  }),
);

recipeRoutes.delete(
  "/:id/like",
  requireAuth,
  validate(recipeIdParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);

    await prisma.recipeLike.deleteMany({
      where: {
        userId: req.user!.id,
        recipeId,
      },
    });

    return res.json({
      message: "Recipe unliked",
    });
  }),
);
