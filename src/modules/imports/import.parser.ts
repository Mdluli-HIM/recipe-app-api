type ParsedIngredient = {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  note?: string | null;
  position: number;
  isOptional: boolean;
};

type ParsedStep = {
  position: number;
  instruction: string;
  timerMinutes?: number | null;
};

type ParsedRecipeDraft = {
  title: string;
  description?: string | null;
  ingredients: ParsedIngredient[];
  steps: ParsedStep[];
  originalText?: string;
};

const UNIT_WORDS = [
  "g",
  "kg",
  "ml",
  "l",
  "cup",
  "cups",
  "tbsp",
  "tablespoon",
  "tablespoons",
  "tsp",
  "teaspoon",
  "teaspoons",
  "pinch",
  "clove",
  "cloves",
  "slice",
  "slices",
  "can",
  "cans",
  "packet",
  "packets",
];

function cleanLine(line: string) {
  return line
    .replace(/^[-*•]\s*/, "")
    .replace(/^\d+[.)]\s*/, "")
    .trim();
}

function isIngredientHeading(line: string) {
  return /^(ingredients?|you need)\s*:?\s*$/i.test(line.trim());
}

function isStepHeading(line: string) {
  return /^(instructions?|method|directions?|steps?|preparation)\s*:?\s*$/i.test(
    line.trim(),
  );
}

function parseQuantity(value: string) {
  const cleaned = value.trim();

  if (cleaned.includes("/")) {
    const [top, bottom] = cleaned.split("/").map(Number);
    if (!Number.isNaN(top) && !Number.isNaN(bottom) && bottom !== 0) {
      return top / bottom;
    }
  }

  const numberValue = Number(cleaned);
  return Number.isNaN(numberValue) ? null : numberValue;
}

export function parseIngredientLine(
  line: string,
  position: number,
): ParsedIngredient {
  const cleaned = cleanLine(line);

  const ingredientRegex = new RegExp(
    `^(?<quantity>\\d+(?:\\.\\d+)?|\\d+\\/\\d+)?\\s*(?<unit>${UNIT_WORDS.join(
      "|",
    )})?\\s*(?<name>.+)$`,
    "i",
  );

  const match = cleaned.match(ingredientRegex);
  const groups = match?.groups;

  if (!groups) {
    return {
      name: cleaned,
      quantity: null,
      unit: null,
      note: null,
      position,
      isOptional: false,
    };
  }

  let name = groups.name?.trim() ?? cleaned;
  let note: string | null = null;

  const noteMatch = name.match(/^(?<name>.+?),\s*(?<note>.+)$/);

  if (noteMatch?.groups) {
    name = noteMatch.groups.name.trim();
    note = noteMatch.groups.note.trim();
  }

  return {
    name,
    quantity: groups.quantity ? parseQuantity(groups.quantity) : null,
    unit: groups.unit ?? null,
    note,
    position,
    isOptional: /optional/i.test(cleaned),
  };
}

export function parseRecipeText(text: string): ParsedRecipeDraft {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const title = lines[0] ?? "Untitled Recipe";

  const ingredientLines: string[] = [];
  const stepLines: string[] = [];

  let currentSection: "ingredients" | "steps" | "unknown" = "unknown";

  for (const line of lines.slice(1)) {
    if (isIngredientHeading(line)) {
      currentSection = "ingredients";
      continue;
    }

    if (isStepHeading(line)) {
      currentSection = "steps";
      continue;
    }

    if (currentSection === "ingredients") {
      ingredientLines.push(line);
      continue;
    }

    if (currentSection === "steps") {
      stepLines.push(line);
      continue;
    }

    const looksLikeIngredient =
      /^\d/.test(line) ||
      UNIT_WORDS.some((unit) => new RegExp(`\\b${unit}\\b`, "i").test(line));

    if (looksLikeIngredient) {
      ingredientLines.push(line);
    } else {
      stepLines.push(line);
    }
  }

  const ingredients = ingredientLines.map((line, index) =>
    parseIngredientLine(line, index),
  );

  const steps = stepLines.map((line, index) => ({
    position: index,
    instruction: cleanLine(line),
    timerMinutes: null,
  }));

  return {
    title,
    description: null,
    ingredients,
    steps,
    originalText: text,
  };
}
