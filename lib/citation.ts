import { units, type Nutrient } from "./food";
// Match both label order and prose order. A number elsewhere in a cited sentence is insufficient.
export function supportsValue(text: string, key: Nutrient, value: number) {
  const names: Partial<Record<Nutrient, string>> = {
    Calories: "(?:calories|energy)",
    Fat: "(?:total fat|(?<!saturated )(?<!trans )fat)",
    Carbohydrates: "(?:total carbohydrates?|carbohydrates?|carbs)",
    Fiber: "(?:dietary fib(?:er|re)|fib(?:er|re))",
    Sugar: "(?:total sugars?|(?<!added )sugars?)",
  };
  const name = names[key] || key,
    unit =
      units[key] === "µg"
        ? "(?:µg|μg|mcg)"
        : units[key] === "g"
          ? "(?:grams?|g)"
          : units[key] === "mg"
            ? "(?:milligrams?|mg)"
            : "(?:kcal|calories)";
  const number = "(\\d[\\d,]*(?:\\.\\d+)?)";
  const cleaned = text.replace(/[*_]/g, "");
  const expressions = [
    new RegExp(
      "\\b" +
        name +
        "\\s*(?:[:=|–-]|of|is|are)?\\s*" +
        number +
        "\\s*" +
        unit +
        "\\b",
      "gi",
    ),
    new RegExp(
      "\\b" + number + "\\s*" + unit + "\\s+(?:of\\s+)?" + name + "\\b",
      "gi",
    ),
  ];
  if (key === "Calories")
    expressions.push(
      new RegExp("\\b" + number + "\\s*(?:kcal|calories)\\b", "gi"),
      new RegExp(
        "\\bcalories\\s*[:=]\\s*" + number + "(?![\\d.])(?:\\s*[,;|.]|\\s*$)",
        "gi",
      ),
    );
  return expressions.some((re) =>
    Array.from(cleaned.matchAll(re)).some(
      (m) => Number(m[1].replaceAll(",", "")) === value,
    ),
  );
}
