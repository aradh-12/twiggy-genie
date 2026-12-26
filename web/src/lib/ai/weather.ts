const coordinates: Record<string, [number, number]> = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.0760, 72.8777],
  Delhi: [28.6139, 77.2090],
  Hyderabad: [17.3850, 78.4867],
  Pune: [18.5204, 73.8567],
  Chennai: [13.0827, 80.2707]
};

const cache = new Map<string, {
  value: string;
  expires: number;
}>();

export async function getWeatherContext(city: string): Promise<string> {
  const point = coordinates[city];
  if (!point) return "Weather unavailable.";

  const cached = cache.get(city);

  if (cached && cached.expires > Date.now()) {
    return cached.value;
  }

  try {
    const [lat, lon] = point;

    const url = new URL("https://api.open-meteo.com/v1/forecast");

    url.search = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      current: "temperature_2m,precipitation,weather_code",
      timezone: "Asia/Kolkata"
    }).toString();

    const response = await fetch(url, {
      signal: AbortSignal.timeout(3000)
    });

    if (!response.ok) return "Weather unavailable.";

    const data = await response.json();
    const current = data.current;

    if (!current ||
        !Number.isFinite(current.temperature_2m) ||
        !Number.isFinite(current.precipitation)) {
      return "Weather unavailable.";
    }

    const temperature = current.temperature_2m;

    const condition =
      current.precipitation > 0 ? "rainy" :
      temperature >= 32 ? "hot" :
      temperature <= 18 ? "cold" :
      "moderate";

    const value =
      `${city}: ${temperature} degrees Celsius, ${condition}.`;

    cache.set(city, {
      value,
      expires: Date.now() + 600000
    });

    return value;
  } catch {
    return "Weather unavailable.";
  }
}
