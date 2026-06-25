import jwt from "jsonwebtoken";
import { prisma } from "../db/prisma";
import { env } from "../config/env";
import { HttpError } from "../utils/http-error";
import { asyncHandler } from "../utils/async-handler";

type JwtPayload = {
  userId: string;
};

function getTokenFromHeader(authorization?: string) {
  if (!authorization) return null;
  if (!authorization.startsWith("Bearer ")) return null;
  return authorization.replace("Bearer ", "").trim();
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = getTokenFromHeader(req.headers.authorization);

  if (!token) {
    throw new HttpError(401, "Authentication required");
  }

  const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw new HttpError(401, "Invalid or inactive user");
  }

  req.user = {
    id: user.id,
    email: user.email,
    role: user.role,
  };

  next();
});

export const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = getTokenFromHeader(req.headers.authorization);

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
      },
    });

    if (user && user.status === "ACTIVE") {
      req.user = {
        id: user.id,
        email: user.email,
        role: user.role,
      };
    }
  } catch {
    // Optional auth should not block public routes.
  }

  next();
});
