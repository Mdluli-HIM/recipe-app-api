import { Router } from "express";
import crypto from "crypto";
import { prisma } from "../../db/prisma";
import { env } from "../../config/env";
import { requireAuth, optionalAuth } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";
import {
  createShareParamSchema,
  createShareSchema,
  shareTokenParamSchema,
} from "./share.validation";
import { recipeInclude } from "../recipes/recipe.helpers";

export const shareRoutes = Router();

function createShareToken() {
  return crypto.randomBytes(8).toString("hex");
}

shareRoutes.post(
  "/recipes/:id/share",
  requireAuth,
  validate(createShareParamSchema, "params"),
  validate(createShareSchema),
  asyncHandler(async (req, res) => {
    const recipeId = String(req.params.id);

    const recipe = await prisma.recipe.findUnique({
      where: { id: recipeId },
    });

    if (!recipe) {
      throw new HttpError(404, "Recipe not found");
    }

    if (recipe.ownerId !== req.user!.id) {
      throw new HttpError(403, "Only the recipe owner can share this recipe");
    }

    if (recipe.visibility === "PRIVATE" && req.body.makeUnlisted) {
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: {
          visibility: "UNLISTED",
        },
      });
    }

    if (recipe.visibility === "PRIVATE" && !req.body.makeUnlisted) {
      throw new HttpError(
        400,
        "Private recipes cannot be opened by other users. Make it unlisted or public first.",
      );
    }

    const shareToken = createShareToken();

    const share = await prisma.recipeShare.create({
      data: {
        recipeId: recipe.id,
        createdById: req.user!.id,
        shareToken,
        expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      },
    });

    return res.status(201).json({
      message: "Share link created",
      share: {
        ...share,
        shareUrl: `${env.CLIENT_URL}/r/${shareToken}`,
      },
    });
  }),
);

shareRoutes.get(
  "/share/:shareToken",
  optionalAuth,
  validate(shareTokenParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const shareToken = String(req.params.shareToken);

    const share = await prisma.recipeShare.findUnique({
      where: { shareToken },
      include: {
        recipe: {
          include: recipeInclude,
        },
      },
    });

    if (!share || !share.isActive) {
      throw new HttpError(404, "Share link not found");
    }

    if (share.expiresAt && share.expiresAt < new Date()) {
      throw new HttpError(410, "Share link has expired");
    }

    const recipe = share.recipe;

    if (recipe.visibility === "PRIVATE" && recipe.ownerId !== req.user?.id) {
      throw new HttpError(403, "This recipe is private");
    }

    await prisma.recipeShare.update({
      where: { id: share.id },
      data: {
        viewCount: {
          increment: 1,
        },
      },
    });

    return res.json({
      share: {
        id: share.id,
        shareToken: share.shareToken,
        viewCount: share.viewCount + 1,
        saveCount: share.saveCount,
      },
      recipe,
    });
  }),
);

shareRoutes.delete(
  "/share/:shareToken",
  requireAuth,
  validate(shareTokenParamSchema, "params"),
  asyncHandler(async (req, res) => {
    const shareToken = String(req.params.shareToken);

    const share = await prisma.recipeShare.findUnique({
      where: { shareToken },
      include: {
        recipe: true,
      },
    });

    if (!share) {
      throw new HttpError(404, "Share link not found");
    }

    const canDeactivate =
      share.createdById === req.user!.id ||
      share.recipe.ownerId === req.user!.id;

    if (!canDeactivate) {
      throw new HttpError(403, "You cannot deactivate this share link");
    }

    await prisma.recipeShare.update({
      where: { id: share.id },
      data: {
        isActive: false,
      },
    });

    return res.json({
      message: "Share link deactivated",
    });
  }),
);
