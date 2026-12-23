import { mealSchema, type Meal } from "./food";
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("leaflog", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("meals", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transact<T>(
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction("meals", mode),
      request = run(tx.objectStore("meals"));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onabort = tx.onerror = () => {
      db.close();
      reject(tx.error ?? request.error);
    };
  });
}
export async function readMeals() {
  return mealSchema
    .array()
    .parse(await transact("readonly", (s) => s.getAll()));
}
export async function saveMeal(meal: Meal) {
  const valid = mealSchema.parse(meal);
  await transact("readwrite", (s) => s.put(valid));
}
export async function deleteMeal(id: string) {
  await transact("readwrite", (s) => s.delete(id));
}
