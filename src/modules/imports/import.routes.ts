import { Router } from "express";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import { validate } from "../../middleware/validate";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";
import { linkImportSchema, textImportSchema } from "./import.validation";
import { parseIngredientLine, parseRecipeText } from "./import.parser";

export const importRoutes = Router();

type JsonLdRecipe = {
  "@type"?: string | string[];
  name?: string;
  description?: string;
  image?: string | string[] | { url?: string } | Array<{ url?: string }>;
  recipeIngredient?: string[];
  recipeInstructions?: unknown;
  prepTime?: string;
  cookTime?: string;
  totalTime?: string;
  recipeYield?: string | string[];
};

function getYouTubeVideoId(url: string) {
  const parsed = new URL(url);

  if (parsed.hostname.includes("youtu.be")) {
    return parsed.pathname.replace("/", "");
  }

  if (parsed.hostname.includes("youtube.com")) {
    return parsed.searchParams.get("v");
  }

  return null;
}

function isYouTubeUrl(url: string) {
  const parsed = new URL(url);
  return (
    parsed.hostname.includes("youtube.com") ||
    parsed.hostname.includes("youtu.be")
  );
}

function getFirstImage(image: JsonLdRecipe["image"]) {
  if (!image) return null;

  if (typeof image === "string") return image;

  if (Array.isArray(image)) {
    const first = image[0];

    if (typeof first === "string") return first;
    return first?.url ?? null;
  }

  return image.url ?? null;
}

function isRecipeJsonLd(item: unknown): item is JsonLdRecipe {
  if (!item || typeof item !== "object") return false;

  const typeValue = (item as JsonLdRecipe)["@type"];

  if (typeof typeValue === "string") {
    return typeValue.toLowerCase() === "recipe";
  }

  if (Array.isArray(typeValue)) {
    return typeValue.some((value) => value.toLowerCase() === "recipe");
  }

  return false;
}

function flattenJsonLd(input: unknown): unknown[] {
  if (!input) return [];

  if (Array.isArray(input)) {
    return input.flatMap(flattenJsonLd);
  }

  if (typeof input === "object") {
    const objectValue = input as { "@graph"?: unknown[] };

    if (Array.isArray(objectValue["@graph"])) {
      return [input, ...objectValue["@graph"].flatMap(flattenJsonLd)];
    }
  }

  return [input];
}

function parseInstructionItem(item: unknown): string[] {
  if (!item) return [];

  if (typeof item === "string") {
    return [item];
  }

  if (Array.isArray(item)) {
    return item.flatMap(parseInstructionItem);
  }

  if (typeof item === "object") {
    const objectValue = item as {
      text?: string;
      name?: string;
      itemListElement?: unknown[];
    };

    if (objectValue.text) return [objectValue.text];

    if (objectValue.itemListElement) {
      return objectValue.itemListElement.flatMap(parseInstructionItem);
    }

    if (objectValue.name) return [objectValue.name];
  }

  return [];
}

async function importYouTubeLink(url: string) {
  const videoId = getYouTubeVideoId(url);

  if (!videoId) {
    throw new HttpError(400, "Invalid YouTube URL");
  }

  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    url,
  )}&format=json`;

  const response = await fetch(oembedUrl);

  if (!response.ok) {
    throw new HttpError(400, "Could not read YouTube video details");
  }

  const data = (await response.json()) as {
    title?: string;
    author_name?: string;
    thumbnail_url?: string;
  };

  return {
    sourceType: "YOUTUBE_LINK",
    sourceUrl: url,
    title: data.title ?? "YouTube Recipe",
    description: data.author_name ? `Video by ${data.author_name}` : null,
    imageUrl:
      data.thumbnail_url ??
      `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
    ingredients: [],
    steps: [],
  };
}

async function importWebsiteLink(url: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "RecipeAppBot/1.0",
    },
  });

  if (!response.ok) {
    throw new HttpError(400, "Could not read this website link");
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  const jsonLdItems: unknown[] = [];

  $('script[type="application/ld+json"]').each((_index, element) => {
    const raw = $(element).text();

    try {
      const parsed = JSON.parse(raw) as unknown;
      jsonLdItems.push(...flattenJsonLd(parsed));
    } catch {
      // Ignore broken JSON-LD blocks.
    }
  });

  const recipeJsonLd = jsonLdItems.find(isRecipeJsonLd);

  if (recipeJsonLd) {
    const ingredientLines = recipeJsonLd.recipeIngredient ?? [];
    const instructionLines = parseInstructionItem(
      recipeJsonLd.recipeInstructions,
    );

    return {
      sourceType: "WEBSITE_LINK",
      sourceUrl: url,
      title: recipeJsonLd.name ?? $("title").text() ?? "Imported Recipe",
      description: recipeJsonLd.description ?? null,
      imageUrl: getFirstImage(recipeJsonLd.image),
      servings: recipeJsonLd.recipeYield ?? null,
      ingredients: ingredientLines.map((line, index) =>
        parseIngredientLine(line, index),
      ),
      steps: instructionLines.map((instruction, index) => ({
        position: index,
        instruction,
        timerMinutes: null,
      })),
    };
  }

  const dom = new JSDOM(html, { url });
  const readable = new Readability(dom.window.document).parse();

  return {
    sourceType: "WEBSITE_LINK",
    sourceUrl: url,
    title:
      readable?.title ??
      $('meta[property="og:title"]').attr("content") ??
      $("title").text() ??
      "Imported Recipe",
    description:
      $('meta[name="description"]').attr("content") ??
      $('meta[property="og:description"]').attr("content") ??
      readable?.excerpt ??
      null,
    imageUrl: $('meta[property="og:image"]').attr("content") ?? null,
    ingredients: [],
    steps: readable?.textContent
      ? [
          {
            position: 0,
            instruction:
              "We could not fully structure this recipe. Review the source content and add ingredients/steps manually.",
            timerMinutes: null,
          },
        ]
      : [],
  };
}

importRoutes.post(
  "/text",
  validate(textImportSchema),
  asyncHandler(async (req, res) => {
    const draft = parseRecipeText(req.body.text);

    return res.json({
      message: "Recipe text parsed",
      draft: {
        sourceType: "TEXT_IMPORT",
        ...draft,
      },
    });
  }),
);

importRoutes.post(
  "/link",
  validate(linkImportSchema),
  asyncHandler(async (req, res) => {
    const { url } = req.body;

    const draft = isYouTubeUrl(url)
      ? await importYouTubeLink(url)
      : await importWebsiteLink(url);

    return res.json({
      message: "Recipe link imported",
      draft,
    });
  }),
);
