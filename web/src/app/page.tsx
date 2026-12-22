"use client";

import { useEffect, useState } from "react";

type Restaurant = { id: string; name: string; cuisine: string; city: string; rating: number; is_open: boolean };
type Dish = { id: string; name: string; veg_type: string; price: number; prep_minutes: number; spice_level: number; allergens: string[] };
type Result = { cities: string[]; restaurantCount: number; restaurants: Restaurant[]; restaurant: Restaurant; menuSize: number; dishes: Dish[] };

export default function Home() {
  const [city, setCity] = useState("Bengaluru");
  const [restaurantId, setRestaurantId] = useState("R001");
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: Result } | null>(null);
  const [errorKey, setErrorKey] = useState("");
  const params = new URLSearchParams({ city, q: query, veg: String(vegOnly) });
  if (restaurantId) params.set("restaurant", restaurantId);
  const url = "/api/menu?" + params.toString();
  const key = url + "#" + retry;

  // Delay rapid keystrokes and discard stale requests when filters change.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error("Menu unavailable");
        const data: Result = await response.json();
        if (!controller.signal.aborted) {
          setLoaded({ key, data });
          setErrorKey("");
        }
      } catch {
        if (!controller.signal.aborted) setErrorKey(key);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, key]);

  const failed = errorKey === key;
  if (!loaded) return <main className="p-10" role="status">
    {failed ? <button onClick={() => setRetry(n => n + 1)}>Menu unavailable. Retry</button> : "Loading Twiggy Genie…"}
  </main>;

  const result = loaded.data;
  const { cities, restaurants: options, restaurant, dishes: visible } = result;
  const pending = loaded.key !== key;
  const switching = restaurant.city !== city || (restaurantId !== "" && restaurant.id !== restaurantId);

  return (
    <main className="min-h-screen bg-[#faf7ef] px-5 py-8 font-sans text-[#203c31] sm:px-10">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-2xl font-black tracking-tight">Twiggy <span className="text-[#bc471e]">Genie</span></p>
          <p className="text-sm">Menu preview · {cities.length} cities · {result.restaurantCount} restaurants</p>
        </header>
        {failed && <p role="alert" className="mb-4">Unable to load menu. <button className="underline" onClick={() => setRetry(n => n + 1)}>Retry</button></p>}
        <section className="rounded-3xl bg-[#163e32] p-6 text-white sm:p-10">
          <div className="flex flex-wrap gap-5">
            <label className="grid gap-1 text-sm">City
              <select className="rounded-lg bg-white p-3 text-base text-neutral-900"
                value={city} onChange={e => {
                  setCity(e.target.value);
                  setRestaurantId("");
                  setQuery("");
                }}>
                {cities.map(c => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="grid max-w-full gap-1 text-sm">Restaurant
              <select disabled={pending || failed} className="min-w-0 rounded-lg bg-white p-3 text-base text-neutral-900"
                value={restaurant.id} onChange={e => {
                  setRestaurantId(e.target.value);
                  setQuery("");
                }}>
                {options.map(r => <option key={r.id} value={r.id}>{r.name} · {r.id}</option>)}
              </select>
            </label>
          </div>
          <h1 className="mt-8 font-serif text-4xl sm:text-6xl">{switching ? "Loading menu…" : restaurant.name}</h1>
          <p hidden={switching} className="mt-3 text-sm text-orange-100">{restaurant.cuisine} · ★ {restaurant.rating} · {restaurant.is_open ? "Open" : "Closed"} · {result.menuSize} dishes</p>
        </section>
        <div className="my-6 flex flex-wrap items-center gap-4">
          <input type="search" aria-label="Search menu" placeholder="Search this menu" className="min-w-0 grow rounded-xl border border-stone-300 bg-white p-3"
            value={query} maxLength={100} onChange={e => setQuery(e.target.value)} />
          <label className="flex items-center gap-2"><input type="checkbox" checked={vegOnly} onChange={e => setVegOnly(e.target.checked)} /> Veg only</label>
          <span aria-live="polite">{failed ? "Unavailable" : pending ? "Searching…" : visible.length + " results"}</span>
        </div>
        {!failed && !pending && !visible.length && <p>No matches. Try another dish or clear the filters.</p>}
        <ul className="grid gap-4 md:grid-cols-2">
          {!pending && !failed && visible.map(d => (
            <li key={d.id} className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex justify-between gap-4 text-lg font-bold">
                <h2>{d.name}</h2><span className="text-[#b94119]">₹{d.price}</span>
              </div>
              <p className="my-2 text-sm">{d.id} · {d.veg_type} · {d.prep_minutes} min prep · Spice {d.spice_level}/5</p>
              <p className="text-sm text-stone-600">Listed allergens — {d.allergens.join(", ") || "None listed"}</p>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
