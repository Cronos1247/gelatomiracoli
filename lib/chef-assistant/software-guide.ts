import type { ChefAssistantContext, ChefAssistantResponse } from "@/lib/chef-assistant/types";

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
}

function hasAny(value: string, terms: string[]) {
  return terms.some((term) => value.includes(term));
}

function isGuideQuestion(value: string) {
  return /\b(how|what|where|when|why|can|should|best way|walk me through|explain|help|guide|workflow|process)\b/.test(
    value
  );
}

function guideResponse(
  summary: string,
  title: string,
  subtitle: string,
  bullets: string[]
): ChefAssistantResponse {
  return {
    summary,
    cards: [
      {
        id: `guide-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        type: "note",
        title,
        subtitle,
        bullets,
      },
    ],
  };
}

export function buildSoftwareGuideResponse(
  message: string,
  context: ChefAssistantContext
): ChefAssistantResponse | null {
  const normalized = normalize(message);

  if (!isGuideQuestion(normalized)) {
    return null;
  }

  if (
    hasAny(normalized, ["display case", "display cases", "case", "cases", "case setpoint"]) &&
    (hasAny(normalized, ["temp", "temperature", "serving", "range", "pac", "split", "select"]) ||
      isGuideQuestion(normalized))
  ) {
    return guideResponse(
      "Here is the clean way to think about it: make each case a serving-temperature lane, then balance recipes into the lane they belong in.",
      "Balance Across Cases",
      `${context.displayType} planning`,
      [
        "Build or reopen each recipe in the Lab and pick the intended display case before saving.",
        "Use one case for your main standard range, then use the other for formulas that naturally want a different serving temperature.",
        "Chocolate, nut pastes, sorbets, and low-sugar recipes often need their own PAC/temperature attention instead of being forced into one case setting.",
        "After you assign recipes in Cases, rebalance any outlier in the Lab until its PAC and recipe temperature fit that case.",
      ]
    );
  }

  if (hasAny(normalized, ["pac", "pod", "solids", "sweetness", "freezing power"])) {
    return guideResponse(
      "PAC, POD, and solids are the main dashboard numbers for whether a recipe will scoop well and taste balanced.",
      "Recipe Physics",
      "What the Lab numbers mean",
      [
        "PAC estimates softness and serving temperature. Higher PAC usually means a softer, colder-serving recipe.",
        "POD is sweetness power. Lowering sweetness without losing scoopability usually means changing the sugar mix, not just removing sugar.",
        "Solids are everything in the recipe that is not water. They help body, texture, cost, and yield.",
        "Use the target ranges from the selected archetype or display case as the practical goal, not one universal number for every flavor.",
      ]
    );
  }

  if (hasAny(normalized, ["recommended temperature", "recipe temp", "case setpoint", "serving temp"])) {
    return guideResponse(
      "Recipe Temp is the app's estimate of where that formula wants to serve; Case Setpoint is the case temperature you choose in Equipment.",
      "Serving Temperature",
      "Recipe temp versus case setpoint",
      [
        "Use Recipe Temp to understand the formula's natural serving behavior.",
        "Use Case Setpoint to define the display case environment.",
        "When a display case is selected, the Lab compares the recipe against that case's temperature and PAC range.",
        "If they do not match, rebalance the recipe for the case or assign it to a better temperature band.",
      ]
    );
  }

  if (hasAny(normalized, ["out of range", "wrong range", "warning", "too soft", "too icy", "too sandy"])) {
    return guideResponse(
      "When a recipe looks out of range, check the target first, then the ingredients driving the numbers.",
      "Out Of Range Recipes",
      "How to troubleshoot balance warnings",
      [
        "Confirm the selected archetype and display case match the recipe you are trying to make.",
        "Check high-dosage flavor pastes, nut pastes, chocolate, fruit purees, and stabilizers because they can move fat, sugar, solids, PAC, and POD quickly.",
        "If the case target is the issue, rebalance for that case instead of changing the case to fit one recipe.",
        "If the recipe still feels wrong, compare PAC, POD, solids, overrun, and serving temperature together.",
      ]
    );
  }

  if (hasAny(normalized, ["master white base", "white base", "neutral base", "base recipe"])) {
    return guideResponse(
      "For a white base, start from a base-style archetype and keep the flavor side neutral.",
      "Master White Base",
      "Neutral base workflow",
      [
        "Open Recipe Lab and choose a classic dairy or from-scratch style archetype.",
        "Use Master White Base or a neutral dairy target as the main flavor direction.",
        "Balance the base for the case where it will be served or stored.",
        "Save it as its own Vault recipe, then use inclusions or flavor accents later when you build finished flavors.",
      ]
    );
  }

  if (hasAny(normalized, ["multi flavor", "multi-flavor", "secondary", "accent", "variegato", "inclusion"])) {
    return guideResponse(
      "Multi-flavor recipes work best when one flavor leads and the others support it.",
      "Multi-Flavor Recipes",
      "Primary, secondary, and accent roles",
      [
        "Use primary flavor for the main formula driver.",
        "Use secondary flavors at a smaller role so they do not take over the balance.",
        "Use accents for citrus, herbs, vanilla, spice, ribbons, or other supporting notes.",
        "Watch the ingredient table roles so flavor, sweetener, dairy, fat, and stabilizer rows stay understandable.",
      ]
    );
  }

  if (
    hasAny(normalized, ["add ingredient", "remove ingredient", "ingredient row", "locked row", "roles"]) &&
    hasAny(normalized, ["lab", "recipe"])
  ) {
    return guideResponse(
      "In the Lab, ingredients are organized by role so the formula stays readable while you edit it.",
      "Lab Ingredient Rows",
      "Adding and removing formula ingredients",
      [
        "Use Add Ingredient for primary, secondary, accent, sweetener, dairy/liquid, fat, or stabilizer roles.",
        "Rows that are safe to remove show a remove control.",
        "Locked structural rows may be protected when the archetype needs them.",
        "After adding or removing anything, recheck PAC, POD, solids, and serving temperature before saving.",
      ]
    );
  }

  if (hasAny(normalized, ["save", "vault", "library", "print", "export", "nutrition", "label"])) {
    return guideResponse(
      "The Vault is the clean record of recipes you are ready to keep, compare, print, or send into production.",
      "Vault And Outputs",
      "Saving, exporting, and labels",
      [
        "Save from Recipe Lab after the recipe math and production details look right.",
        "Open saved recipes from Library to review metrics, costs, ingredient rows, and any label snapshot.",
        "Use Print or Export for production sheets and sharing workflows.",
        "Generate nutrition labels from the Lab; saved recipes keep the label snapshot so you can reopen it later.",
      ]
    );
  }

  if (hasAny(normalized, ["create", "make", "build", "recreate", "recipe", "recipes"])) {
    return guideResponse(
      "I would rebuild recipes one at a time in the Lab, save clean versions, then compare them in the Library and Cases.",
      "Recipe Workflow",
      "From old formula to balanced app recipe",
      [
        "Start in Recipe Lab with the closest archetype: classic dairy, chocolate/nut, fruit sorbet, clean label, or custom.",
        "Choose the main flavor, batch size, and target display case before you start fine tuning.",
        "Review PAC, POD, solids, ingredient roles, and serving temperature before saving.",
        "Save the final version to the Vault so it can be opened later, assigned to Cases, printed, exported, or labeled.",
      ]
    );
  }

  if (hasAny(normalized, ["default pantry", "foundation", "private pantry", "custom ingredient", "master pantry"])) {
    return guideResponse(
      "The app starts with a curated foundation, then lets each user add private shop-specific ingredients.",
      "Pantry Ownership",
      "Default and private ingredients",
      [
        "New users receive the curated foundation pantry with common dairy, sugars, stabilizers, fruit profiles, and flavor items.",
        "Custom ingredients are saved under the signed-in user.",
        "Editing a shared/default ingredient should create or update your private copy rather than changing the master item.",
        "Instant bases, glazes, toppings, and decorative products should usually stay out of balance eligibility.",
      ]
    );
  }

  if (
    hasAny(normalized, [
      "pantry",
      "ingredient",
      "ingredients",
      "scan",
      "pdf",
      "label",
      "spec sheet",
      "balance eligibility",
      "eligible",
    ])
  ) {
    return guideResponse(
      "Pantry is where the app learns the real physics of your ingredients, so it is worth keeping those entries clean.",
      "Pantry Workflow",
      "Ingredients, scans, and balance eligibility",
      [
        "Add ingredients manually from Pantry, or scan a PDF/image and review the extracted values before saving.",
        "Make sure fat, sugar, solids, water, PAC, POD, dosage, cost, and product form are reasonable.",
        "Use balance eligibility to keep toppings, glazes, instant bases, and decorative products out of core recipe balancing.",
        "Editing a default pantry item should create your private copy, so your shop data stays separate from the master pantry.",
      ]
    );
  }

  if (hasAny(normalized, ["equipment", "batch freezer", "freezer", "overrun", "machine"])) {
    return guideResponse(
      "Equipment gives the Lab realistic production limits, so recipes match the machine you will actually run.",
      "Equipment Setup",
      "Batch freezer and display case settings",
      [
        "Set the batch freezer brand, model, min/max batch size, and expected overrun.",
        "Use overrun as your starting air estimate, then adjust it after real production tests.",
        "Set display cases with target temperature and PAC guidance so the Lab can compare recipes against the case they will live in.",
        "When equipment changes, reopen important recipes and recheck yield, batch size, and serving behavior.",
      ]
    );
  }

  if (hasAny(normalized, ["access", "login", "sign in", "sign up", "portal", "ios", "iphone"])) {
    return guideResponse(
      "Use the portal or iOS build as the same shared app experience.",
      "Accessing The App",
      "Portal and mobile entry",
      [
        "Open the Gelato Miracoli portal and sign in.",
        "The portal sends signed-in users into the unified mobile/web app.",
        "The iOS build uses the same core workflow, so testers should be checking one shared experience.",
        "If sign-in loops or fails, check account confirmation and session state first.",
      ]
    );
  }

  if (hasAny(normalized, ["test", "tester", "verify", "qa", "first check"])) {
    return guideResponse(
      "For testing, walk through the real production path before edge cases.",
      "Tester Checklist",
      "What to verify first",
      [
        "Check sign-up/sign-in and default pantry visibility.",
        "Add a custom ingredient and scan a spec sheet or label.",
        "Create a recipe, select a display case, save it to Library, then reopen it.",
        "Verify print/export, nutrition label generation, equipment save, and mobile scrolling in Lab and Pantry.",
      ]
    );
  }

  if (hasAny(normalized, ["where", "section", "home", "profile", "settings", "navigate", "navigation"])) {
    return guideResponse(
      "Most work starts from Home, then moves into Lab, Pantry, Library, Cases, Equipment, or Profile depending on what you are trying to do.",
      "Where Things Live",
      "Quick app map",
      [
        "Home is the starting dashboard.",
        "Lab is for creating and balancing recipes.",
        "Pantry is for ingredient data and scans.",
        "Library is the recipe vault.",
        "Cases is for display case planning, and Equipment/Profile hold production and account settings.",
      ]
    );
  }

  if (hasAny(normalized, ["assistant", "maestro", "what can you do", "help me"])) {
    return guideResponse(
      "I can help with recipe planning, recipe diagnostics, navigation, pantry setup, and production workflows inside Gelato Miracoli.",
      "Assistant Help",
      "What to ask",
      [
        "Ask workflow questions like 'how should I split recipes between cases?'",
        "Ask recipe commands like 'create dark chocolate orange 3kg.'",
        "Ask diagnostics like 'my pistachio is too hard' or 'make this less sweet.'",
        "Ask pantry questions like 'how do I scan a spec sheet?' or 'what is balance eligibility?'",
      ]
    );
  }

  return null;
}
