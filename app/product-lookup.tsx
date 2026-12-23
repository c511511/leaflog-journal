import { useState } from "react";
import {
  applyLabel,
  candidateSchema,
  labelSchema,
  type Candidate,
} from "../lib/label";
import type { Item } from "../lib/food";
export default function ProductLookup({
  item,
  update,
  signIn,
  initial,
}: {
  item: Item;
  update: (v: Item) => void;
  signIn: () => void;
  initial: Candidate[];
}) {
  const [query, setQuery] = useState(item.name),
    [options, setOptions] = useState<Candidate[]>(initial),
    [message, setMessage] = useState(""),
    [busy, wait] = useState(false);
  async function run(input: { id: number } | { query: string }) {
    wait(true);
    setMessage("");
    try {
      const r = await fetch("/api/product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const json = await r.json();
      if (r.status === 401) {
        signIn();
        setMessage("Sign in above, then retry your lookup.");
        return;
      }
      if (!r.ok) throw Error(json.error);
      if ("id" in input) {
        update(applyLabel(item, labelSchema.parse(json.label)));
        setOptions([]);
        setMessage(
          "Published values applied. Confirm your portion before saving.",
        );
        return;
      }
      const matches = candidateSchema.array().parse(json.matches);
      setOptions(matches);
      setMessage(
        matches.length
          ? "Choose only the matching brand, flavor and package size."
          : "No matches. Try the barcode or a shorter brand and flavor name.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Lookup unavailable.");
    } finally {
      wait(false);
    }
  }
  return (
    <details open={initial.length > 0 || undefined}>
      <summary>Find a published product label</summary>
      <label>
        Brand, flavor or barcode
        <input
          value={query}
          maxLength={240}
          onChange={(e) => {
            setQuery(e.target.value);
            setOptions([]);
          }}
        />
      </label>
      <button
        type="button"
        disabled={busy || query.trim().length < 2}
        onClick={() => run({ query: query.trim() })}
      >
        Search USDA labels
      </button>
      <p role="status" className="fine">
        {busy ? "Looking up label…" : message}
      </p>
      {options.map((o) => (
        <button
          type="button"
          className="block my-2"
          key={o.id}
          disabled={busy}
          onClick={() => run({ id: o.id })}
        >
          {[o.brand, o.name, o.size, o.barcode].filter(Boolean).join(" · ")}
        </button>
      ))}
    </details>
  );
}
