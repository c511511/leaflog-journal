"use client";
import { candidateSchema, type Candidate } from "../lib/label";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Leaf,
  SunMoon,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Plus,
  Download,
  Trash2,
  ImagePlus,
  LogOut,
  ChevronDown,
} from "lucide-react";
import {
  blank,
  itemSchema,
  keys,
  localDay,
  sum,
  units,
  type Meal,
  type Item,
  type Nutrient,
} from "../lib/food";
import { readMeals, saveMeal, deleteMeal } from "../lib/storage";
import { preparePhoto } from "../lib/photo";
import Review from "./review";
import Week from "./week";
import { weekDays } from "../lib/week";
const fmt = (v: number) =>
  Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(v);
export default function Page() {
  const [weekly, setWeekly] = useState(false);
  const [day, date] = useState(""),
    [meals, list] = useState<Meal[]>([]),
    [ready, loaded] = useState(false),
    [draft, edit] = useState<Meal | null>(null),
    [matches, setMatches] = useState<Record<string, Candidate[]>>({}),
    [suggestions, links] = useState(""),
    [error, alert] = useState(""),
    [status, report] = useState(""),
    [busy, loading] = useState(""),
    [auth, login] = useState(false),
    [loginOpen, ask] = useState(false),
    [password, pass] = useState(""),
    [online, network] = useState(true),
    [confirm, del] = useState(""),
    [theme, appearance] = useState("system");
  const camera = useRef<HTMLInputElement>(null),
    gallery = useRef<HTMLInputElement>(null),
    pending = useRef<File | null>(null);
  useEffect(() => {
    const t = localStorage.getItem("leaflog-theme") || "system";
    document.documentElement.dataset.theme = t;
    readMeals()
      .then((v) => {
        date(localDay());
        appearance(t);
        list(v);
        loaded(true);
      })
      .catch(() =>
        alert(
          "Meal storage is unavailable. Open Leaflog in a normal Safari window.",
        ),
      );
    const sync = () => {
      network(navigator.onLine);
      if (navigator.onLine)
        fetch("/api/session", { cache: "no-store" })
          .then((r) => r.json())
          .then((s) => login(s.signedIn === true))
          .catch(() => login(false));
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("/sw.js")
        .catch(() =>
          alert("Offline installation failed. Reopen while online to retry."),
        );
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  function flip() {
    const next =
      theme === "system"
        ? matchMedia("(prefers-color-scheme:dark)").matches
          ? "light"
          : "dark"
        : theme === "dark"
          ? "light"
          : "dark";
    appearance(next);
    localStorage.setItem("leaflog-theme", next);
    document.documentElement.dataset.theme = next;
  }
  function start(items: Item[], title: string) {
    const d = new Date();
    edit({
      id: crypto.randomUUID(),
      date: day || localDay(d),
      time: d.toTimeString().slice(0, 5),
      name: title,
      items,
    });
    window.scrollTo(0, 0);
  }
  async function scan(file: File) {
    alert("");
    report("");
    loading("Preparing photo…");
    try {
      const blob = await preparePhoto(file);
      loading("Identifying food and checking references…");
      const r = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: blob,
      });
      const body = await r.json();
      if (r.status === 401) {
        login(false);
        pending.current = file;
        ask(true);
        return;
      }
      if (!r.ok) throw Error(body.error || "Scan failed.");
      const items = itemSchema.array().min(1).parse(body.items);
      setMatches(
        Object.fromEntries(
          Object.entries(body.matches || {}).map(([k, v]) => [
            k,
            candidateSchema.array().parse(v),
          ]),
        ),
      );
      links(body.suggestions || "");
      start(items, items[0].name);
    } catch (e) {
      alert(
        e instanceof Error
          ? e.message
          : "Scan failed. Try a JPEG or add a meal manually.",
      );
    } finally {
      loading("");
    }
  }
  function choose(file?: File) {
    if (!file) return;
    if (auth) void scan(file);
    else {
      pending.current = file;
      ask(true);
    }
  }
  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    loading("Signing in…");
    alert("");
    try {
      const r = await fetch("/api/session", { method: "POST", body: password });
      const b = await r.json();
      if (!r.ok) throw Error(b.error);
      login(true);
      pass("");
      ask(false);
      const f = pending.current;
      pending.current = null;
      if (f) await scan(f);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      loading("");
    }
  }
  const entries = meals
      .filter((m) => m.date === day)
      .sort((a, b) => a.time.localeCompare(b.time)),
    foods = entries.flatMap((m) => m.items);
  function number(k: Nutrient) {
    const s = sum(foods, k);
    return !foods.length
      ? "0"
      : s.value === null
        ? "—"
        : fmt(s.value) + (s.partial ? "*" : "");
  }
  function shift(n: number) {
    const d = new Date(day + "T12:00:00");
    d.setDate(d.getDate() + n);
    date(localDay(d));
  }
  function backup() {
    const blob = new Blob([JSON.stringify({ version: 1, meals }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "leaflog-" + localDay() + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const loginForm = loginOpen && (
    <form onSubmit={signIn} className="editor">
      <p className="fine">Use your personal Leaflog password.</p>
      {error && <p role="alert">{error}</p>}
      <label>
        Personal password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => pass(e.target.value)}
        />
      </label>
      <div className="chips">
        <button disabled={!!busy}>
          {weekly || draft ? "Sign in" : "Sign in & scan"}
        </button>
        <button
          type="button"
          onClick={() => {
            ask(false);
            pending.current = null;
            pass("");
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
  return (
    <main>
      <header>
        <div className="brand">
          <span>
            <Leaf size={21} />
          </span>
          Leaflog
        </div>
        <div className="flex gap-2">
          <button
            className="icon"
            title="Switch theme"
            aria-label="Switch theme"
            onClick={flip}
          >
            <SunMoon size={20} />
          </button>
          {auth && (
            <button
              className="icon"
              aria-label="Sign out"
              onClick={async () => {
                try {
                  const r = await fetch("/api/session", { method: "DELETE" });
                  if (!r.ok) throw Error();
                  login(false);
                  report("Signed out.");
                } catch {
                  alert("Could not sign out. Try again online.");
                }
              }}
            >
              <LogOut size={18} />
            </button>
          )}
        </div>
      </header>
      {error && !loginOpen && (
        <div role="alert" className="notice">
          {error} <button onClick={() => alert("")}>Dismiss</button>
        </div>
      )}
      {!online && (
        <p className="notice">
          Offline · Your journal is available. Scanning resumes online.
        </p>
      )}
      {!draft && (
        <nav aria-label="Journal view" className="chips mt-4">
          {["Day", "Week"].map((v, i) => (
            <button
              key={v}
              aria-pressed={weekly === Boolean(i)}
              disabled={!ready || !!busy}
              onClick={() => {
                setWeekly(Boolean(i));
                ask(false);
                pass("");
                pending.current = null;
                alert("");
              }}
            >
              {v}
            </button>
          ))}
        </nav>
      )}
      {!weekly && loginForm}
      {draft ? (
        <Review
          initial={draft}
          matches={matches}
          signIn={() => {
            login(false);
            ask(true);
            window.scrollTo(0, 0);
          }}
          suggestions={suggestions}
          close={() => edit(null)}
          save={async (m) => {
            await saveMeal(m);
            list(await readMeals());
            date(m.date);
            edit(null);
            report("Meal saved on this device.");
          }}
        />
      ) : weekly && day ? (
        <Week
          key={weekDays(day)[0]}
          day={day}
          meals={meals}
          online={online}
          auth={auth}
          shift={shift}
          loginForm={loginForm}
          signIn={() => {
            alert("");
            ask(true);
          }}
          expired={() => {
            login(false);
            ask(true);
          }}
          openDay={(d) => {
            date(d);
            setWeekly(false);
            ask(false);
          }}
        />
      ) : (
        <>
          <section className="heading">
            <div>
              <p className="eyebrow">
                {day &&
                  new Date(day + "T12:00").toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
              </p>
              <h1>{day === localDay() ? "Today’s journal" : "Food journal"}</h1>
            </div>
            <div className="day-nav">
              <button
                aria-label="Previous day"
                onClick={() => shift(-1)}
                disabled={!day}
              >
                <ChevronLeft size={16} />
              </button>
              <label className="datepick">
                Date
                <input
                  aria-label="Journal date"
                  type="date"
                  value={day}
                  onChange={(e) => e.target.value && date(e.target.value)}
                />
              </label>
              <button
                aria-label="Next day"
                onClick={() => shift(1)}
                disabled={!day}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </section>
          <section className="summary">
            <div className="energy">
              <div>
                <p className="eyebrow">Daily energy</p>
                <p className="cal">
                  {number("Calories")} <small>kcal</small>
                </p>
              </div>
              <div className="plate" aria-hidden="true">
                <Leaf size={38} strokeWidth={1.2} />
              </div>
            </div>
            <div className="macros">
              {(["Protein", "Carbohydrates", "Fat"] as const).map((k, i) => (
                <div key={k}>
                  <small>
                    <i className={"dot d" + i} />
                    {k === "Carbohydrates" ? "Carbs" : k}
                  </small>
                  <strong>
                    {number(k)} <small>g</small>
                  </strong>
                </div>
              ))}
            </div>
          </section>
          <details className="detail">
            <summary>
              All nutrients <ChevronDown size={15} />
            </summary>
            <dl>
              {keys.map((k) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>
                    {number(k)} {units[k]}
                  </dd>
                </div>
              ))}
            </dl>
            {foods.length > 0 && (
              <p className="fine">— unavailable · * partial total</p>
            )}
          </details>
          <section className="capture">
            <button
              className="primary"
              disabled={!ready || !!busy || !online}
              onClick={() => camera.current?.click()}
            >
              <Camera size={20} /> Photograph meal
            </button>
            <button
              className="gallery"
              aria-label="Choose existing photo"
              title="Choose existing photo"
              disabled={!ready || !!busy || !online}
              onClick={() => gallery.current?.click()}
            >
              <ImagePlus size={21} />
            </button>
            <input
              hidden
              ref={camera}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <input
              hidden
              ref={gallery}
              type="file"
              accept="image/*"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </section>
          <p role="status" className="fine">
            {busy || status}
          </p>
          <section>
            <div className="section-title">
              <h2>Meal log</h2>
              <button
                disabled={!ready || !!busy}
                onClick={() => {
                  links("");
                  setMatches({});
                  start([blank()], "");
                }}
              >
                <Plus size={15} /> Manual entry
              </button>
            </div>
            {!ready ? (
              <p>Opening journal…</p>
            ) : entries.length === 0 ? (
              <div className="empty">
                <BookOpen size={28} strokeWidth={1.4} />
                <h3>No meals logged</h3>
                <p>Photograph a meal or add one by hand.</p>
              </div>
            ) : (
              entries.map((m) => {
                const s = sum(m.items, "Calories");
                return (
                  <article className="entry" key={m.id}>
                    <button
                      className="meal"
                      onClick={() => {
                        links("");
                        setMatches({});
                        edit(m);
                      }}
                    >
                      <small>{m.time.slice(0, 5)}</small>
                      <strong>{m.name}</strong>
                      <span>
                        {s.value === null
                          ? "Unknown energy"
                          : fmt(s.value) +
                            " kcal" +
                            (s.partial ? " (partial)" : "")}
                      </span>
                    </button>
                    <button
                      className="icon"
                      aria-label={"Delete " + m.name}
                      onClick={() => del(m.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                    {confirm === m.id && (
                      <div className="chips">
                        <button
                          onClick={async () => {
                            try {
                              await deleteMeal(m.id);
                              list(await readMeals());
                              del("");
                            } catch {
                              alert("Deletion failed.");
                            }
                          }}
                        >
                          Confirm delete
                        </button>
                        <button onClick={() => del("")}>Keep meal</button>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </section>
          <footer>
            <span>
              <Leaf size={14} /> Stored on this device
            </span>
            <button disabled={!ready} onClick={backup}>
              <Download size={15} /> Export JSON
            </button>
          </footer>
        </>
      )}
    </main>
  );
}
