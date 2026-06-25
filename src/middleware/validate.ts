import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";

type RequestSource = "body" | "query" | "params";

export function validate(schema: ZodTypeAny, source: RequestSource = "body") {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.parse(req[source]);
    req[source] = parsed;
    next();
  };
}
