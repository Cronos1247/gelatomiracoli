import { NextResponse } from "next/server";
import { parseNutritionLabelText } from "@/lib/nutrition-proxy";
import { parsePreGelTechnicalSheet } from "@/lib/process-ingredient-pdf";
import { parseLocalTechnicalSheetBytes } from "@/lib/process-ingredient-pdf-server";

export const runtime = "nodejs";

function numericValue(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function normalizeFileName(value: string | undefined) {
  return (value ?? "ingredient-scan").replace(/\s+/g, " ").trim();
}

function inferCategory(name: string, parsedCategory?: string | null) {
  const text = `${name} ${parsedCategory ?? ""}`.toLowerCase();

  if (/milk|cream|butter|ricotta|mascarpone|yogurt|dairy/.test(text)) {
    return "Dairy";
  }

  if (/dextrose|sucrose|glucose|sugar|fructose/.test(text)) {
    return "Sugar";
  }

  if (/base|stabilizer|neutro|totalbase|diamante|structure/.test(text)) {
    return "Base/Stabilizer";
  }

  if (/frozen|iqf/.test(text)) {
    return "Frozen Fruit";
  }

  if (/strawberry|raspberry|blueberry|mango|banana|lemon|orange|apple|pear|peach|fruit/.test(text)) {
    return "Fresh Fruit";
  }

  return "Flavor Paste";
}

function inferProductForm(name: string, category: string, parsedCategory?: string | null) {
  const text = `${name} ${category} ${parsedCategory ?? ""}`.toLowerCase();

  if (/\bss\b|\bar\b|5\s*star|five\s*star|accents?|speedy|sprint|instant|soft\s*serve/.test(text)) {
    return "instant";
  }

  if (/evolution|glaze|fortefrutto|coriandolina|variegate/.test(text)) {
    return "glaze";
  }

  if (/topping/.test(text)) {
    return "topping";
  }

  if (/frozen|iqf/.test(text)) {
    return "frozen";
  }

  if (/fresh fruit|strawberry|raspberry|blueberry|mango|banana|lemon|orange|apple|pear|peach|fruit/.test(text)) {
    return "fresh";
  }

  if (/milk|cream|butter|ricotta|mascarpone|yogurt|dairy/.test(text)) {
    return "dairy";
  }

  if (/dextrose|sucrose|glucose|sugar|fructose/.test(text)) {
    return "sugar";
  }

  if (/base|stabilizer|neutro|totalbase|diamante|structure/.test(text)) {
    return "stabilizer";
  }

  if (/powder/.test(text)) {
    return "powder";
  }

  if (/paste|pasta|flavor/.test(text)) {
    return "paste";
  }

  return "other";
}

function isBalanceEligible(name: string, category: string, productForm: string) {
  const text = `${name} ${category}`.toLowerCase();

  return (
    !["instant", "glaze", "topping"].includes(productForm) &&
    !/\bss\b|\bar\b|5\s*star|five\s*star|accents?|speedy|sprint|instant|soft\s*serve|topping|coriandolina|evolution|glaze|fortefrutto|yoguspecial/.test(
      text
    ) &&
    !/\b(chili chocolate|red orange)\b/.test(text)
  );
}

function normalizeParsedIngredient(parsed: ReturnType<typeof parsePreGelTechnicalSheet>) {
  const extracted = parsed.extracted;
  const totalSolids = numericValue(extracted.total_solids_pct);
  const waterPct = Math.max(0, Math.round((100 - totalSolids) * 100) / 100);
  const category = inferCategory(extracted.name, extracted.category);
  const productForm = inferProductForm(extracted.name, category, extracted.category);

  return {
    name: extracted.name,
    brand_name: extracted.brand_name || "",
    product_code: extracted.product_code || "",
    category,
    fat_pct: numericValue(extracted.fat_pct),
    protein_pct: numericValue(extracted.protein_g),
    protein_g: numericValue(extracted.protein_g),
    msnf_pct: numericValue(extracted.msnf_pct),
    sugar_pct: numericValue(extracted.sugar_pct),
    brix_pct: numericValue(extracted.sugar_pct),
    total_solids_pct: totalSolids,
    water_pct: waterPct,
    pac_value: numericValue(extracted.pac_value),
    pod_value: numericValue(extracted.pod_value),
    dosage_guideline_per_kg: extracted.dosage_guideline,
    average_market_cost: numericValue(extracted.average_market_cost),
    cost_per_container: numericValue(extracted.cost_per_container),
    container_size_g: numericValue(extracted.container_size_g) || 1000,
    is_cold_process: extracted.is_cold_process,
    is_hot_process: !extracted.is_cold_process && /hot|pasteuri|cook|heat/i.test(parsed.rawText),
    product_form: productForm,
    balance_eligible: isBalanceEligible(extracted.name, category, productForm),
    extraction_source: extracted.extraction_source,
    raw_ocr_dump: parsed.rawText.slice(0, 8000),
  };
}

function normalizeNutritionScan(rawText: string, fileName: string) {
  const nutrition = parseNutritionLabelText(rawText);
  const totalSolids = numericValue(nutrition.totalSolids);
  const name = normalizeFileName(fileName).replace(/\.[a-z0-9]+$/i, "");
  const category = inferCategory(name);
  const productForm = inferProductForm(name, category);

  return {
    name,
    brand_name: "",
    product_code: "",
    category,
    fat_pct: nutrition.fat,
    protein_pct: nutrition.protein,
    protein_g: nutrition.protein,
    msnf_pct: nutrition.protein,
    sugar_pct: nutrition.sugars,
    brix_pct: nutrition.sugars,
    total_solids_pct: totalSolids,
    water_pct: Math.max(0, Math.round((100 - totalSolids) * 100) / 100),
    pac_value: nutrition.carbohydrates,
    pod_value: nutrition.sugars,
    dosage_guideline_per_kg: null,
    average_market_cost: 0,
    cost_per_container: 0,
    container_size_g: 1000,
    is_cold_process: true,
    is_hot_process: false,
    product_form: productForm,
    balance_eligible: isBalanceEligible(name, category, productForm),
    extraction_source: "Nutrition Label OCR",
    raw_ocr_dump: nutrition.rawText.slice(0, 8000),
  };
}

async function recognizeImageText(bytes: ArrayBuffer) {
  const { recognize } = await import("tesseract.js");
  const result = await recognize(Buffer.from(bytes), "eng");
  return result.data.text;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload a PDF or image file to scan." }, { status: 400 });
  }

  const fileName = normalizeFileName(file.name);
  const contentType = file.type.toLowerCase();
  const bytes = await file.arrayBuffer();

  try {
    if (contentType.includes("pdf") || /\.pdf$/i.test(fileName)) {
      const parsed = await parseLocalTechnicalSheetBytes(new Uint8Array(bytes), fileName);

      return NextResponse.json({
        ingredient: normalizeParsedIngredient(parsed),
        confidenceScore: parsed.confidenceScore,
        needsManualReview: parsed.needsManualReview,
        warningFlags: parsed.warningFlags,
      });
    }

    if (contentType.startsWith("image/") || /\.(png|jpe?g|webp|bmp|tiff?)$/i.test(fileName)) {
      const rawText = await recognizeImageText(bytes);
      const parsed = parsePreGelTechnicalSheet(rawText, fileName);
      const nutrition = parseNutritionLabelText(rawText);
      const hasNutritionValues = nutrition.fat > 0 || nutrition.carbohydrates > 0 || nutrition.protein > 0;
      const ingredient =
        parsed.confidenceScore >= 55
          ? normalizeParsedIngredient(parsed)
          : normalizeNutritionScan(rawText, fileName);

      return NextResponse.json({
        ingredient,
        confidenceScore: hasNutritionValues ? Math.max(parsed.confidenceScore, 55) : Math.max(parsed.confidenceScore, 30),
        needsManualReview: true,
        warningFlags: [...new Set([...parsed.warningFlags, "camera_ocr_review_required"])],
      });
    }

    return NextResponse.json(
      { error: "Unsupported file type. Use a PDF, JPG, PNG, WebP, BMP, or TIFF." },
      { status: 415 }
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to scan this ingredient file. Try a clearer photo or PDF.",
      },
      { status: 500 }
    );
  }
}
