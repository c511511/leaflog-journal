import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { analysisInput, insight, weeklyReport } from "../lib/week";
import type { Meal } from "../lib/food";
import type { z } from "zod";
const fmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
function label(date: string) {
  return new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
export default function Week({
  day,
  meals,
  online,
  auth,
  signIn,
  loginForm,
  expired,
  shift,
  openDay,
}: {
  day: string;
  meals: Meal[];
  online: boolean;
  auth: boolean;
  signIn: () => void;
  loginForm: React.ReactNode;
  expired: () => void;
  shift: (n: number) => void;
  openDay: (d: string) => void;
}) {
  const report = weeklyReport(day, meals),
    energy = report.averages[0];
  const [result, setResult] = useState<z.infer<typeof insight> | null>(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  async function analyze() {
    if (!auth) {
      signIn();
      return;
    }
    wait(true);
    fail("");
    try {
      const response = await fetch("/api/week", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(analysisInput(report)),
      });
      const json = await response.json();
      if (response.status === 401) {
        expired();
        return;
      }
      if (!response.ok) throw Error(json.error || "Weekly review unavailable.");
      setResult(insight.parse(json));
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not reach Gemini.");
    } finally {
      wait(false);
    }
  }
  return (
    <section>
      <div className="heading">
        <div>
          <p className="eyebrow">Weekly journal</p>
          <h1>Week in review</h1>
        </div>
        <div className="day-nav">
          <button aria-label="Previous week" onClick={() => shift(-7)}>
            <ChevronLeft size={20} />
          </button>
          <button aria-label="Next week" onClick={() => shift(7)}>
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
      <p>
        {label(report.days[0].date)} – {label(report.days[6].date)}
      </p>
      <div className="summary my-4">
        <p className="eyebrow">Average logged calories per day</p>
        <p className="cal">
          {energy.value === null ? "—" : fmt.format(energy.value)}{" "}
          <small>kcal</small>
        </p>
        <p>
          {energy.days} contributing {energy.days === 1 ? "day" : "days"} ·{" "}
          {report.logged} of 7 days logged
        </p>
      </div>
      <details className="detail">
        <summary>Daily nutrient averages</summary>
        <p className="fine">
          Each average includes logged days with a value for every food for that
          nutrient. Missing days and unknown values are excluded.
        </p>
        <dl>
          {report.averages.map((a) => (
            <div key={a.key}>
              <dt>{a.key}</dt>
              <dd>
                {a.value === null
                  ? "Unavailable"
                  : fmt.format(a.value) + " " + a.unit + " · " + a.days + "d"}
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <section className="editor">
        <h2>Meal patterns</h2>
        <p className="fine">
          {report.logged
            ? "Send this week’s meal names, foods, portions and averages to Gemini for habit suggestions. Up to three reviews per 24 hours."
            : "Log a meal this week to get a review."}
        </p>
        {loginForm || (
          <button
            className="primary"
            disabled={!online || (auth && !report.logged) || busy}
            onClick={analyze}
          >
            {busy
              ? "Reviewing meals…"
              : !online
                ? "Analysis requires internet"
                : !auth
                  ? "Sign in for analysis"
                  : "Analyze this week"}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {result && (
          <div aria-live="polite">
            {(["patterns", "suggestions"] as const).map((k) => (
              <div key={k}>
                <h3 className="mt-4">
                  {k === "patterns" ? "Patterns in your log" : "Habits to try"}
                </h3>
                <ul className="list-disc pl-5">
                  {result[k].map((v, i) => (
                    <li key={i} className="my-2">
                      {v}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
      <h2>Daily entries</h2>
      {report.days.map((d) => (
        <article key={d.date} className="entry">
          <button className="meal" onClick={() => openDay(d.date)}>
            <strong>
              {new Date(d.date + "T12:00").toLocaleDateString(undefined, {
                weekday: "long",
                day: "numeric",
                month: "short",
              })}
            </strong>
            <small>
              {d.meals.length
                ? d.meals.map((m) => m.name).join(" · ")
                : "No meals logged"}
            </small>
          </button>
        </article>
      ))}
    </section>
  );
}
