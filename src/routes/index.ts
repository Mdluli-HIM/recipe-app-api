import { Router } from "express";
import { authRoutes } from "../modules/auth/auth.routes";
import { profileRoutes } from "../modules/profiles/profile.routes";
import { recipeRoutes } from "../modules/recipes/recipe.routes";
import { importRoutes } from "../modules/imports/import.routes";
import { shareRoutes } from "../modules/shares/share.routes";
import { feedRoutes } from "../modules/feed/feed.routes";
import {
  uploadRoutes,
  recipeImageRoutes,
} from "../modules/uploads/upload.routes";

export const apiRoutes = Router();

apiRoutes.get("/health", (_req, res) => {
  return res.json({
    status: "ok",
    service: "recipe-app-api",
    timestamp: new Date().toISOString(),
  });
});

apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/profiles", profileRoutes);
apiRoutes.use("/recipes", recipeRoutes);
apiRoutes.use("/recipes", recipeImageRoutes);
apiRoutes.use("/imports", importRoutes);
apiRoutes.use("/uploads", uploadRoutes);
apiRoutes.use("/feed", feedRoutes);
apiRoutes.use("/", shareRoutes);
