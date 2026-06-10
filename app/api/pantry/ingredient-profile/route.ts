import { NextResponse } from "next/server";

type NutrientMap = Record<string, number>;

type ProfileDraft = {
  name: string;
  category: string;
  sourceName: string;
  sourceType: "open_food_facts" | "usda_fooddata_central" | "curated_fallback";
  sourceId?: number | string | null;
  sourceUrl?: string | null;
  confidenceScore: number;
  ingredient: {
    name: string;
    name_en: string;
    name_es: string;
    name_it: string;
    brand_name?: string | null;
    product_code?: string | null;
    upc?: string | null;
    category: string;
    is_flavor: boolean;
    is_base_ingredient: boolean;
    is_cold_process: boolean;
    is_hot_process: boolean;
    fat_pct: number;
    protein_pct: number;
    protein_g: number;
    msnf_pct: number;
    sugar_pct: number;
    brix_pct: number;
    total_solids_pct: number;
    water_pct: number;
    pac_value: number;
    pod_value: number;
    dosage_guideline_per_kg: number;
    average_market_cost: number;
    status: string;
    product_form:
      | "paste"
      | "fresh"
      | "frozen"
      | "dairy"
      | "sugar"
      | "stabilizer"
      | "instant"
      | "glaze"
      | "topping"
      | "powder"
      | "other";
    balance_eligible: boolean;
  };
};

const CURATED_PROFILES: Record<string, Partial<ProfileDraft["ingredient"]>> = {
  "peanut butter": {
    name: "Peanut Butter",
    category: "Flavor Paste",
    fat_pct: 50.4,
    protein_pct: 25.1,
    sugar_pct: 9.2,
    brix_pct: 9.2,
    total_solids_pct: 98.1,
    water_pct: 1.9,
    pac_value: 9.2,
    pod_value: 9.2,
    dosage_guideline_per_kg: 100,
  },
  blueberry: {
    name: "Blueberry",
    category: "Fresh Fruit",
    fat_pct: 0.3,
    protein_pct: 0.7,
    sugar_pct: 10,
    brix_pct: 10,
    total_solids_pct: 14.5,
    water_pct: 85.5,
    pac_value: 10,
    pod_value: 10,
    dosage_guideline_per_kg: 350,
  },
  basil: {
    name: "Basil",
    category: "Fresh Fruit",
    fat_pct: 0.6,
    protein_pct: 3.2,
    sugar_pct: 0.3,
    brix_pct: 0.3,
    total_solids_pct: 7.7,
    water_pct: 92.3,
    pac_value: 0.3,
    pod_value: 0.3,
    dosage_guideline_per_kg: 8,
  },
  orange: {
    name: "Orange",
    category: "Fresh Fruit",
    fat_pct: 0.1,
    protein_pct: 0.9,
    sugar_pct: 9.4,
    brix_pct: 9.4,
    total_solids_pct: 13.1,
    water_pct: 86.9,
    pac_value: 9.4,
    pod_value: 9.4,
    dosage_guideline_per_kg: 300,
  },
  "dark chocolate": {
    name: "Dark Chocolate",
    category: "Flavor Paste",
    fat_pct: 31,
    protein_pct: 7.8,
    sugar_pct: 24,
    brix_pct: 24,
    total_solids_pct: 99,
    water_pct: 1,
    pac_value: 24,
    pod_value: 24,
    dosage_guideline_per_kg: 120,
  },
};

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function titleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function getNutrient(food: Record<string, unknown>, names: string[]) {
  const nutrients = Array.isArray(food.foodNutrients) ? food.foodNutrients : [];
  const targets = names.map(normalize);

  for (const nutrient of nutrients) {
    if (!nutrient || typeof nutrient !== "object") {
      continue;
    }

    const record = nutrient as Record<string, unknown>;
    const name = normalize(
      typeof record.nutrientName === "string"
        ? record.nutrientName
        : typeof record.name === "string"
          ? record.name
          : ""
    );

    if (!targets.some((target) => name.includes(target))) {
      continue;
    }

    const value = Number(record.value ?? record.amount ?? NaN);

    if (Number.isFinite(value)) {
      return value;
    }
  }

  return 0;
}

function inferCategory(query: string) {
  const normalized = normalize(query);

  if (/milk|cream|butter|ricotta|mascarpone|yogurt/.test(normalized)) {
    return "Dairy";
  }

  if (/sugar|dextrose|sucrose|glucose/.test(normalized)) {
    return "Sugar";
  }

  if (/blueberry|strawberry|raspberry|blackberry|orange|lemon|lime|mango|banana|basil|mint|fruit/.test(normalized)) {
    return "Fresh Fruit";
  }

  return "Flavor Paste";
}

function inferProductForm(category: string, query: string): ProfileDraft["ingredient"]["product_form"] {
  const normalized = normalize(`${category} ${query}`);

  if (/coffee|cafe|caffe|caff[eè]/.test(normalized) && /instant|powder|granules?/.test(normalized)) {
    return "powder";
  }

  if (/instant/.test(normalized)) {
    return "instant";
  }

  if (/powder/.test(normalized)) {
    return "powder";
  }

  if (/frozen|iqf/.test(normalized)) {
    return "frozen";
  }

  if (/fresh fruit|blueberry|strawberry|raspberry|blackberry|orange|lemon|lime|mango|banana|basil|mint/.test(normalized)) {
    return "fresh";
  }

  if (/milk|cream|butter|ricotta|mascarpone|yogurt|dairy/.test(normalized)) {
    return "dairy";
  }

  if (/sugar|dextrose|sucrose|glucose/.test(normalized)) {
    return "sugar";
  }

  if (/base|stabilizer/.test(normalized)) {
    return "stabilizer";
  }

  if (/paste|peanut butter|chocolate|cocoa|hazelnut|pistachio|vanilla|coconut/.test(normalized)) {
    return "paste";
  }

  return "other";
}

function makeDraft({
  query,
  nutrients,
  sourceName,
  sourceType,
  sourceId = null,
  sourceUrl = null,
  confidenceScore,
  brandName = null,
  productCode = null,
  upc = null,
}: {
  query: string;
  nutrients: NutrientMap;
  sourceName: string;
  sourceType: ProfileDraft["sourceType"];
  sourceId?: number | string | null;
  sourceUrl?: string | null;
  confidenceScore: number;
  brandName?: string | null;
  productCode?: string | null;
  upc?: string | null;
}): ProfileDraft {
  const name = titleCase(query);
  const fat = round(nutrients.fat ?? 0);
  const protein = round(nutrients.protein ?? 0);
  const sugar = round(nutrients.sugar ?? nutrients.carbohydrates ?? 0);
  const water = round(nutrients.water ?? Math.max(0, 100 - (nutrients.totalSolids ?? 0)));
  const totalSolids = round(nutrients.totalSolids ?? Math.max(0, 100 - water));
  const category = inferCategory(query);
  const productForm = inferProductForm(category, query);
  const dosage =
    category === "Fresh Fruit" ? (/basil|mint/.test(normalize(query)) ? 8 : 350) : 100;

  return {
    name,
    category,
    sourceName,
    sourceType,
    sourceId,
    sourceUrl,
    confidenceScore,
    ingredient: {
      name,
      name_en: name,
      name_es: name,
      name_it: name,
      brand_name: brandName,
      product_code: productCode,
      upc,
      category,
      is_flavor: category === "Flavor Paste" || category === "Fresh Fruit",
      is_base_ingredient: false,
      is_cold_process: true,
      is_hot_process: false,
      fat_pct: fat,
      protein_pct: protein,
      protein_g: protein,
      msnf_pct: protein,
      sugar_pct: sugar,
      brix_pct: sugar,
      total_solids_pct: totalSolids,
      water_pct: water,
      pac_value: sugar,
      pod_value: sugar,
      dosage_guideline_per_kg: dosage,
      average_market_cost: 0,
      status: sourceType === "usda_fooddata_central" ? "draft_usda" : "draft_curated",
      product_form: productForm,
      balance_eligible: !["instant", "glaze", "topping"].includes(productForm),
    },
  };
}

function curatedDraft(query: string): ProfileDraft {
  const key = normalize(query);
  const profile =
    CURATED_PROFILES[key] ??
    Object.entries(CURATED_PROFILES).find(([name]) => key.includes(name) || name.includes(key))?.[1];
  const name = profile?.name ?? titleCase(query);
  const category = profile?.category ?? inferCategory(query);
  const productForm = inferProductForm(category, query);
  const water = profile?.water_pct ?? Math.max(0, 100 - (profile?.total_solids_pct ?? 0));
  const totalSolids = profile?.total_solids_pct ?? Math.max(0, 100 - water);
  const sugar = profile?.sugar_pct ?? 0;
  const protein = profile?.protein_pct ?? profile?.protein_g ?? 0;

  return {
    name,
    category,
    sourceName: "Curated generic profile",
    sourceType: "curated_fallback",
    sourceId: key,
    sourceUrl: null,
    confidenceScore: profile ? 72 : 45,
    ingredient: {
      name,
      name_en: name,
      name_es: name,
      name_it: name,
      brand_name: null,
      product_code: null,
      upc: null,
      category,
      is_flavor: category === "Flavor Paste" || category === "Fresh Fruit",
      is_base_ingredient: false,
      is_cold_process: true,
      is_hot_process: false,
      fat_pct: profile?.fat_pct ?? 0,
      protein_pct: protein,
      protein_g: protein,
      msnf_pct: protein,
      sugar_pct: sugar,
      brix_pct: profile?.brix_pct ?? sugar,
      total_solids_pct: totalSolids,
      water_pct: water,
      pac_value: profile?.pac_value ?? sugar,
      pod_value: profile?.pod_value ?? sugar,
      dosage_guideline_per_kg: profile?.dosage_guideline_per_kg ?? 100,
      average_market_cost: 0,
      status: "draft_curated",
      product_form: productForm,
      balance_eligible: !["instant", "glaze", "topping"].includes(productForm),
    },
  };
}

function numberFromNutriments(product: Record<string, unknown>, keys: string[]) {
  const nutriments = product.nutriments;

  if (!nutriments || typeof nutriments !== "object") {
    return 0;
  }

  const record = nutriments as Record<string, unknown>;

  for (const key of keys) {
    const value = Number(record[key] ?? NaN);

    if (Number.isFinite(value)) {
      return value;
    }
  }

  return 0;
}

function productNameFromOpenFoodFacts(product: Record<string, unknown>, query: string) {
  return (
    [
      product.product_name,
      product.product_name_en,
      product.generic_name,
      product.abbreviated_product_name,
    ].find((value) => typeof value === "string" && value.trim()) as string | undefined
  )?.trim() ?? titleCase(query);
}

function openFoodFactsDraft(product: Record<string, unknown>, query: string): ProfileDraft | null {
  const name = productNameFromOpenFoodFacts(product, query);
  const brand = typeof product.brands === "string" ? product.brands.split(",")[0]?.trim() ?? null : null;
  const code = typeof product.code === "string" ? product.code : null;
  const carbohydrates = numberFromNutriments(product, ["carbohydrates_100g", "carbohydrates"]);
  const sugars = numberFromNutriments(product, ["sugars_100g", "sugars"]);
  const fat = numberFromNutriments(product, ["fat_100g", "fat"]);
  const protein = numberFromNutriments(product, ["proteins_100g", "proteins", "protein_100g"]);
  const fiber = numberFromNutriments(product, ["fiber_100g", "fiber"]);
  const salt = numberFromNutriments(product, ["salt_100g", "salt"]);
  const sodium = numberFromNutriments(product, ["sodium_100g", "sodium"]);
  const estimatedSolids = fat + carbohydrates + protein + fiber + salt + sodium;
  const totalSolids = estimatedSolids > 0 ? Math.min(100, estimatedSolids) : 0;

  if (fat + carbohydrates + protein + sugars <= 0) {
    return null;
  }

  return makeDraft({
    query: name,
    nutrients: {
      fat,
      protein,
      carbohydrates,
      sugar: sugars || carbohydrates,
      water: totalSolids > 0 ? Math.max(0, 100 - totalSolids) : 0,
      totalSolids,
    },
    sourceName: brand ? `${brand} / Open Food Facts` : "Open Food Facts",
    sourceType: "open_food_facts",
    sourceId: code,
    sourceUrl: code ? `https://world.openfoodfacts.org/product/${code}` : null,
    confidenceScore: code ? 82 : 76,
    brandName: brand,
    productCode: code,
    upc: code,
  });
}

async function fetchOpenFoodFactsDraft(query: string) {
  const normalized = normalize(query);
  const fields = [
    "code",
    "product_name",
    "product_name_en",
    "generic_name",
    "abbreviated_product_name",
    "brands",
    "nutriments",
  ].join(",");

  if (/^\d{8,14}$/.test(normalized.replace(/\s+/g, ""))) {
    const barcode = normalized.replace(/\s+/g, "");
    const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
    url.searchParams.set("fields", fields);
    const response = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "GelatoMiracoli/1.0 ingredient lookup" },
    });

    if (response.ok) {
      const payload = (await response.json()) as { product?: Record<string, unknown>; status?: number };

      if (payload.status === 1 && payload.product) {
        return openFoodFactsDraft(payload.product, query);
      }
    }
  }

  const url = new URL("https://world.openfoodfacts.org/cgi/search.pl");
  url.searchParams.set("search_terms", query);
  url.searchParams.set("search_simple", "1");
  url.searchParams.set("action", "process");
  url.searchParams.set("json", "1");
  url.searchParams.set("page_size", "8");
  url.searchParams.set("fields", fields);

  const response = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": "GelatoMiracoli/1.0 ingredient lookup" },
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as { products?: Record<string, unknown>[] };
  const products = Array.isArray(payload.products) ? payload.products : [];

  for (const product of products) {
    const draft = openFoodFactsDraft(product, query);

    if (draft) {
      return draft;
    }
  }

  return null;
}

async function fetchUsdaDraft(query: string) {
  const apiKey =
    process.env.FDC_API_KEY ??
    process.env.USDA_FDC_API_KEY ??
    process.env.NEXT_PUBLIC_FDC_API_KEY ??
    "DEMO_KEY";
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("query", query);
  url.searchParams.set("pageSize", "5");
  url.searchParams.set("dataType", "Foundation,SR Legacy,Survey (FNDDS)");
  url.searchParams.set("api_key", apiKey);

  const response = await fetch(url, { cache: "no-store" });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as { foods?: Record<string, unknown>[] };
  const food = payload.foods?.[0];

  if (!food) {
    return null;
  }

  const water = getNutrient(food, ["Water"]);
  const carbohydrates = getNutrient(food, ["Carbohydrate, by difference"]);
  const sugar = getNutrient(food, ["Sugars, total", "Total Sugars"]);
  const fat = getNutrient(food, ["Total lipid", "Total Fat"]);
  const protein = getNutrient(food, ["Protein"]);
  const totalSolids = water > 0 ? 100 - water : fat + carbohydrates + protein;
  const fdcId = Number(food.fdcId ?? 0);

  return makeDraft({
    query,
    nutrients: {
      fat,
      protein,
      carbohydrates,
      sugar: sugar || carbohydrates,
      water,
      totalSolids,
    },
    sourceName: typeof food.description === "string" ? food.description : "USDA FoodData Central",
    sourceType: "usda_fooddata_central",
    sourceId: fdcId || null,
    sourceUrl: fdcId ? `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients` : null,
    confidenceScore: 86,
  });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("query")?.trim();

  if (!query) {
    return NextResponse.json({ error: "Missing ingredient query." }, { status: 400 });
  }

  try {
    const openFoodFactsDraftResult = await fetchOpenFoodFactsDraft(query);
    const usdaDraft = openFoodFactsDraftResult ? null : await fetchUsdaDraft(query);

    return NextResponse.json({
      profile: openFoodFactsDraftResult ?? usdaDraft ?? curatedDraft(query),
      needsReview: true,
    });
  } catch {
    return NextResponse.json({
      profile: curatedDraft(query),
      needsReview: true,
    });
  }
}
