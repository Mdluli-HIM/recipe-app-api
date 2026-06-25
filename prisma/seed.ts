import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import slugify from "slugify";
import crypto from "crypto";

const prisma = new PrismaClient();

function createSlug(title: string) {
  const base = slugify(title, {
    lower: true,
    strict: true,
    trim: true,
  });

  return `${base}-${crypto.randomBytes(3).toString("hex")}`;
}

async function main() {
  console.log("🌱 Seeding recipe app database...");

  await prisma.recipeLike.deleteMany();
  await prisma.savedRecipe.deleteMany();
  await prisma.recipeShare.deleteMany();
  await prisma.recipeImage.deleteMany();
  await prisma.recipeIngredient.deleteMany();
  await prisma.recipeStep.deleteMany();
  await prisma.recipe.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash("Password123!", 12);

  const marcus = await prisma.user.create({
    data: {
      email: "marcus@example.com",
      passwordHash,
      profile: {
        create: {
          displayName: "Marcus",
          username: "marcus",
          bio: "Home cook building a personal recipe library.",
          avatarUrl: null,
        },
      },
    },
    include: {
      profile: true,
    },
  });

  const amanda = await prisma.user.create({
    data: {
      email: "amanda@example.com",
      passwordHash,
      profile: {
        create: {
          displayName: "Amanda",
          username: "amanda_cooks",
          bio: "Simple family meals and quick dinner ideas.",
          avatarUrl: null,
        },
      },
    },
    include: {
      profile: true,
    },
  });

  const pasta = await prisma.recipe.create({
    data: {
      ownerId: marcus.id,
      title: "Creamy Chicken Pasta",
      slug: createSlug("Creamy Chicken Pasta"),
      description:
        "A simple creamy chicken pasta recipe for quick weeknight dinners.",
      mealType: "Dinner",
      cuisine: "Comfort Food",
      difficulty: "EASY",
      prepTimeMinutes: 10,
      cookTimeMinutes: 25,
      totalTimeMinutes: 35,
      servings: 4,
      visibility: "PUBLIC",
      sourceType: "MANUAL",
      tags: ["chicken", "pasta", "quick dinner"],
      images: {
        create: [
          {
            url: "https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=1200",
            altText: "Creamy chicken pasta in a bowl",
            position: 0,
            isCover: true,
          },
        ],
      },
      ingredients: {
        create: [
          {
            name: "chicken breast",
            quantity: 500,
            unit: "g",
            note: "sliced",
            position: 0,
          },
          {
            name: "pasta",
            quantity: 2,
            unit: "cups",
            note: null,
            position: 1,
          },
          {
            name: "cream",
            quantity: 1,
            unit: "cup",
            note: null,
            position: 2,
          },
          {
            name: "garlic",
            quantity: 2,
            unit: "cloves",
            note: "minced",
            position: 3,
          },
          {
            name: "salt and pepper",
            quantity: null,
            unit: null,
            note: "to taste",
            position: 4,
          },
        ],
      },
      steps: {
        create: [
          {
            position: 0,
            instruction: "Cook the pasta according to the packet instructions.",
            timerMinutes: 10,
          },
          {
            position: 1,
            instruction:
              "Season and fry the chicken in a pan until cooked through.",
            timerMinutes: 12,
          },
          {
            position: 2,
            instruction: "Add garlic and cream, then simmer gently.",
            timerMinutes: 5,
          },
          {
            position: 3,
            instruction: "Mix the pasta into the sauce and serve warm.",
            timerMinutes: null,
          },
        ],
      },
    },
  });

  const pancakes = await prisma.recipe.create({
    data: {
      ownerId: amanda.id,
      title: "Fluffy Breakfast Pancakes",
      slug: createSlug("Fluffy Breakfast Pancakes"),
      description:
        "Soft and fluffy pancakes that are perfect for breakfast or brunch.",
      mealType: "Breakfast",
      cuisine: "American",
      difficulty: "EASY",
      prepTimeMinutes: 10,
      cookTimeMinutes: 15,
      totalTimeMinutes: 25,
      servings: 3,
      visibility: "PUBLIC",
      sourceType: "MANUAL",
      tags: ["breakfast", "sweet", "brunch"],
      images: {
        create: [
          {
            url: "https://images.unsplash.com/photo-1528207776546-365bb710ee93?w=1200",
            altText: "Stack of pancakes",
            position: 0,
            isCover: true,
          },
        ],
      },
      ingredients: {
        create: [
          {
            name: "flour",
            quantity: 2,
            unit: "cups",
            note: null,
            position: 0,
          },
          {
            name: "milk",
            quantity: 1.5,
            unit: "cups",
            note: null,
            position: 1,
          },
          {
            name: "egg",
            quantity: 1,
            unit: null,
            note: null,
            position: 2,
          },
          {
            name: "sugar",
            quantity: 2,
            unit: "tbsp",
            note: null,
            position: 3,
          },
        ],
      },
      steps: {
        create: [
          {
            position: 0,
            instruction: "Mix the dry ingredients in a bowl.",
            timerMinutes: null,
          },
          {
            position: 1,
            instruction: "Whisk in the milk and egg until smooth.",
            timerMinutes: null,
          },
          {
            position: 2,
            instruction:
              "Cook small portions of batter in a hot pan until golden on both sides.",
            timerMinutes: 15,
          },
        ],
      },
    },
  });

  const share = await prisma.recipeShare.create({
    data: {
      recipeId: pasta.id,
      createdById: marcus.id,
      shareToken: crypto.randomBytes(8).toString("hex"),
      isActive: true,
    },
  });

  await prisma.savedRecipe.create({
    data: {
      userId: marcus.id,
      recipeId: pancakes.id,
    },
  });

  console.log("✅ Seed complete");
  console.log("");
  console.log("Demo users:");
  console.log("Marcus:", {
    email: "marcus@example.com",
    password: "Password123!",
  });
  console.log("Amanda:", {
    email: "amanda@example.com",
    password: "Password123!",
  });
  console.log("");
  console.log("Sample share token:", share.shareToken);
}

main()
  .catch((error) => {
    console.error("❌ Seed failed");
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
