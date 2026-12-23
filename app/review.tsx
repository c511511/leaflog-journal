import ProductLookup from "./product-lookup";
import type { Candidate } from "../lib/label";
import { useState } from "react";
import { Trash2, Plus } from "lucide-react";
import {
  blank,
  keys,
  macros,
  mealSchema,
  portions,
  sum,
  units,
  type Item,
  type Meal,
} from "../lib/food";
function FoodEditor({
  item,
  update,
  remove,
  signIn,
  matches,
}: {
  item: Item;
  update: (i: Item) => void;
  remove: () => void;
  signIn: () => void;
  matches: Candidate[];
}) {
  const [mode, setMode] = useState(
    item.photoPortion && item.grams ? "grams" : "servings",
  );
  function change(p: Partial<Item>, corrected = false) {
    update({
      ...item,
      ...p,
      ...(corrected
        ? {
            origin: "Entered by you" as const,
            sources: [],
            estimatedKeys: undefined,
            note: "Reference edited by you.",
          }
        : {}),
    });
  }
  const divisor = portions(1, mode, item);
  return (
    <article className="editor">
      <div className="flex justify-between items-center">
        <strong>Food item</strong>
        <button
          type="button"
          className="icon"
          aria-label="Remove food"
          onClick={remove}
        >
          <Trash2 size={16} />
        </button>
      </div>
      <label>
        Food or product
        <input
          required
          value={item.name}
          maxLength={240}
          onChange={(e) => change({ name: e.target.value }, true)}
        />
      </label>
      <p className="fine">
        {item.packageSize}{" "}
        {item.origin === "Unverified estimate" ? "AI estimate" : item.origin} ·
        per {item.basis}
      </p>
      {item.photoPortion && (
        <p className="fine">
          Photo estimate: {item.photoPortion}. Adjust the quantity to what you
          ate.
        </p>
      )}
      <div className="pair">
        <label>
          Measure
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="servings">Servings</option>
            {item.grams && <option value="grams">Grams</option>}
            {item.packageServings && (
              <option value="package">Fraction of package</option>
            )}
          </select>
        </label>
        <label>
          Consumed
          <input
            aria-label="Quantity consumed"
            type="number"
            required
            min="0.000001"
            step="any"
            value={
              item.portion ? Number((item.portion / divisor).toFixed(6)) : ""
            }
            onChange={(e) =>
              change({ portion: portions(Number(e.target.value), mode, item) })
            }
          />
        </label>
      </div>
      <div className="chips">
        {[
          ["One serving", 1],
          ...(item.packageServings
            ? [
                ["Half package", item.packageServings / 2],
                ["Full package", item.packageServings],
              ]
            : []),
        ].map(([s, v]) => (
          <button
            type="button"
            key={s}
            onClick={() => {
              setMode("servings");
              change({ portion: Number(v) });
            }}
          >
            {s}
          </button>
        ))}
      </div>
      <p className="fine">{item.note}</p>
      {item.sources.map((s) => (
        <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">
          {s.title} ↗{" "}
        </a>
      ))}
      <p className="fine">
        Values per {item.basis}:{" "}
        {Object.entries(item.nutrients)
          .map(
            ([k, v]) =>
              k +
              " " +
              v +
              " " +
              units[k as keyof typeof units] +
              (item.estimatedKeys?.includes(k as keyof typeof units)
                ? " (AI estimate)"
                : ""),
          )
          .join(" · ") || "No nutrient values available yet."}
      </p>
      <ProductLookup
        key={item.name}
        item={item}
        update={update}
        signIn={signIn}
        initial={matches}
      />
      <details>
        <summary>Edit reference values</summary>
        <label>
          Serving description
          <input
            required
            value={item.basis}
            onChange={(e) => change({ basis: e.target.value }, true)}
          />
        </label>
        <div className="pair">
          {(["grams", "packageServings"] as const).map((k) => (
            <label key={k}>
              {k === "grams" ? "Grams per serving" : "Servings per container"}
              <input
                type="number"
                min=".000001"
                step="any"
                value={item[k] ?? ""}
                onChange={(e) => {
                  setMode("servings");
                  change(
                    { [k]: e.target.value ? Number(e.target.value) : null },
                    true,
                  );
                }}
              />
            </label>
          ))}
        </div>
        <div className="pair">
          {keys.map((k) => (
            <label key={k}>
              {k} ({units[k]})
              <input
                type="number"
                step="any"
                min="0"
                placeholder="Unknown"
                value={item.nutrients[k] ?? ""}
                onChange={(e) => {
                  const n = { ...item.nutrients };
                  if (e.target.value === "") delete n[k];
                  else n[k] = Number(e.target.value);
                  change({ nutrients: n }, true);
                }}
              />
            </label>
          ))}
        </div>
      </details>
    </article>
  );
}
export default function Review({
  initial,
  suggestions,
  signIn,
  matches,
  save,
  close,
}: {
  initial: Meal;
  suggestions: string;
  signIn: () => void;
  matches: Record<string, Candidate[]>;
  save: (m: Meal) => Promise<void>;
  close: () => void;
}) {
  const [meal, set] = useState(initial),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const energy = sum(meal.items, "Calories");
  return (
    <form
      className="review"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const parsed = mealSchema.safeParse(meal);
        if (!parsed.success) {
          fail("Check the meal name, date, quantities and reference values.");
          return;
        }
        wait(true);
        try {
          await save(parsed.data);
        } catch {
          fail("Could not save to this device. Check available storage.");
          wait(false);
        }
      }}
    >
      <div className="section-title">
        <h1>Review meal</h1>
        <button type="button" onClick={close}>
          Cancel
        </button>
      </div>
      <label>
        Meal name
        <input
          required
          value={meal.name}
          maxLength={240}
          onChange={(e) => set({ ...meal, name: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          Date
          <input
            required
            type="date"
            value={meal.date}
            onChange={(e) => set({ ...meal, date: e.target.value })}
          />
        </label>
        <label>
          Time
          <input
            required
            type="time"
            value={meal.time}
            onChange={(e) => set({ ...meal, time: e.target.value })}
          />
        </label>
      </div>
      {meal.items.map((item, index) => (
        <FoodEditor
          key={index}
          item={item}
          signIn={signIn}
          matches={matches[item.name] || []}
          update={(i) =>
            set({
              ...meal,
              items: meal.items.map((v, j) => (j === index ? i : v)),
            })
          }
          remove={() =>
            set({ ...meal, items: meal.items.filter((_, i) => i !== index) })
          }
        />
      ))}
      {meal.items.length < 24 && (
        <button
          type="button"
          onClick={() => set({ ...meal, items: [...meal.items, blank()] })}
        >
          <Plus size={16} /> Add ingredient
        </button>
      )}
      {suggestions && (
        <iframe
          title="Google Search suggestions"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          srcDoc={suggestions}
        />
      )}
      <p className="fine">
        Meal total ·{" "}
        {energy.value === null
          ? "Unknown"
          : Math.round(energy.value) +
            " kcal" +
            (energy.partial ? " (partial)" : "")}
      </p>
      <p className="fine">
        {macros
          .slice(1)
          .map((k) => {
            const t = sum(meal.items, k);
            return (
              k +
              " " +
              (t.value === null
                ? "unknown"
                : Number(t.value.toFixed(1)) +
                  " g" +
                  (t.partial ? " (partial)" : ""))
            );
          })
          .join(" · ")}
      </p>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy || !meal.items.length}>
        {busy ? "Saving…" : "Confirm portions & save"}
      </button>
    </form>
  );
}
