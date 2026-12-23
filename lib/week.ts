import { z } from "zod";
import { keys, localDay, sum, units, type Meal } from "./food";
export function weekDays(day: string) {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, () => {
    const label = localDay(d);
    d.setDate(d.getDate() + 1);
    return label;
  });
}
export function weeklyReport(day: string, meals: Meal[]) {
  const dates = weekDays(day);
  const days = dates.map((date) => ({
    date,
    meals: meals
      .filter((m) => m.date === date)
      .sort((a, b) => a.time.localeCompare(b.time)),
  }));
  const foods = days.map((d) => d.meals.flatMap((m) => m.items));
  const averages = keys.map((key) => {
    const totals = foods
      .map((items) => sum(items, key))
      .filter((t) => !t.partial && t.value !== null);
    return {
      key,
      unit: units[key],
      days: totals.length,
      value: totals.length
        ? totals.reduce((n, t) => n + t.value!, 0) / totals.length
        : null,
    };
  });
  return { days, averages, logged: days.filter((d) => d.meals.length).length };
}
export function analysisInput(report: ReturnType<typeof weeklyReport>) {
  return {
    start: report.days[0].date,
    averages: report.averages,
    meals: report.days.flatMap((d) =>
      d.meals.map((m) => ({
        date: m.date,
        time: m.time,
        name: m.name,
        foods: m.items.map((i) => ({
          name: i.name,
          servings: i.portion,
          basis: i.basis,
          origin: i.origin,
          estimatedKeys: i.estimatedKeys,
        })),
      })),
    ),
  };
}
const name = z.string().min(1).max(240);
export const weeklyInput = z
  .object({
    start: z.iso.date(),
    averages: z
      .array(
        z.object({
          key: z.enum(keys),
          unit: z.enum(Object.values(units)),
          days: z.number().int().min(0).max(7),
          value: z.number().nonnegative().nullable(),
        }),
      )
      .length(keys.length),
    meals: z
      .array(
        z.object({
          date: z.iso.date(),
          time: z.iso.time(),
          name,
          foods: z
            .array(
              z.object({
                name,
                servings: z.number().positive().max(10000),
                basis: name,
                origin: z.string().max(32),
                estimatedKeys: z
                  .array(z.enum(keys))
                  .max(keys.length)
                  .optional(),
              }),
            )
            .min(1)
            .max(24),
        }),
      )
      .min(1)
      .max(250),
  })
  .refine((v) => {
    const dates = weekDays(v.start);
    return dates[0] === v.start && v.meals.every((m) => dates.includes(m.date));
  });
export const insight = z.object({
  patterns: z.array(z.string().trim().min(1).max(500)).min(1).max(3),
  suggestions: z.array(z.string().trim().min(1).max(500)).min(1).max(3),
});
