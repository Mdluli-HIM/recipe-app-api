import { Router } from "express";
import { prisma } from "../../db/prisma";
import { requireAuth } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";
import { updateProfileSchema } from "./profile.validation";

export const profileRoutes = Router();

profileRoutes.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const profile = await prisma.profile.findUnique({
      where: { userId: req.user!.id },
    });

    if (!profile) {
      throw new HttpError(404, "Profile not found");
    }

    return res.json({ profile });
  }),
);

profileRoutes.patch(
  "/me",
  requireAuth,
  validate(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const { username } = req.body;

    if (username) {
      const existing = await prisma.profile.findUnique({
        where: { username },
      });

      if (existing && existing.userId !== req.user!.id) {
        throw new HttpError(409, "Username is already taken");
      }
    }

    const profile = await prisma.profile.update({
      where: { userId: req.user!.id },
      data: req.body,
    });

    return res.json({
      message: "Profile updated",
      profile,
    });
  }),
);

profileRoutes.get(
  "/:username",
  asyncHandler(async (req, res) => {
    const username = String(req.params.username);

    const profile = await prisma.profile.findUnique({
      where: { username },
      include: {
        user: {
          select: {
            id: true,
            recipes: {
              where: {
                visibility: "PUBLIC",
              },
              orderBy: {
                createdAt: "desc",
              },
              include: {
                images: true,
                ingredients: true,
                steps: true,
                _count: {
                  select: {
                    savedBy: true,
                    likes: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!profile) {
      throw new HttpError(404, "Profile not found");
    }

    return res.json({ profile });
  }),
);
