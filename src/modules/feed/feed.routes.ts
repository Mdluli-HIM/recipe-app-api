import { Router } from "express";
import { prisma } from "../../db/prisma";
import { optionalAuth } from "../../middleware/auth";
import { asyncHandler } from "../../utils/async-handler";
import { recipeInclude } from "../recipes/recipe.helpers";

export const feedRoutes = Router();

type FeedRecipe = {
  createdAt: Date;
  _count: {
    savedBy: number;
    likes: number;
  };
};

type SavedRecipeFeedItem = {
  createdAt: Date;
  recipe: unknown;
};

const popularCategories = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snacks",
  "Dessert",
  "Smoothies",
  "Pasta",
  "Chicken",
  "Vegetarian",
  "Quick Meals",
];

function getTrendingScore(recipe: FeedRecipe) {
  return recipe._count.savedBy * 2 + recipe._count.likes;
}

function sortTrendingRecipes<T extends FeedRecipe>(recipes: T[]) {
  return recipes.sort((a: T, b: T) => {
    const aScore = getTrendingScore(a);
    const bScore = getTrendingScore(b);

    if (aScore === bScore) {
      return b.createdAt.getTime() - a.createdAt.getTime();
    }

    return bScore - aScore;
  });
}

feedRoutes.get(
  "/home",
  optionalAuth,
  asyncHandler(async (req, res) => {
    const recentByYou = req.user
      ? await prisma.recipe.findMany({
          where: {
            ownerId: req.user.id,
          },
          take: 8,
          orderBy: {
            createdAt: "desc",
          },
          include: recipeInclude,
        })
      : [];

    const savedRecipes = req.user
      ? ((await prisma.savedRecipe.findMany({
          where: {
            userId: req.user.id,
          },
          take: 8,
          orderBy: {
            createdAt: "desc",
          },
          include: {
            recipe: {
              include: recipeInclude,
            },
          },
        })) as SavedRecipeFeedItem[])
      : [];

    const publicRecipes = (await prisma.recipe.findMany({
      where: {
        visibility: "PUBLIC",
      },
      take: 30,
      orderBy: {
        createdAt: "desc",
      },
      include: recipeInclude,
    })) as FeedRecipe[];

    const trendingPublic = sortTrendingRecipes(publicRecipes).slice(0, 10);

    return res.json({
      recentByYou,
      savedRecipes: savedRecipes.map((item: SavedRecipeFeedItem) => ({
        savedAt: item.createdAt,
        recipe: item.recipe,
      })),
      trendingPublic,
      popularCategories,
    });
  }),
);

feedRoutes.get(
  "/trending",
  asyncHandler(async (_req, res) => {
    const recipes = (await prisma.recipe.findMany({
      where: {
        visibility: "PUBLIC",
      },
      take: 50,
      orderBy: {
        createdAt: "desc",
      },
      include: recipeInclude,
    })) as FeedRecipe[];

    const trending = sortTrendingRecipes(recipes).slice(0, 20);

    return res.json({ recipes: trending });
  }),
);

feedRoutes.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    return res.json({
      categories: popularCategories,
    });
  }),
);