export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const toRadians = (degree: number) =>
    degree * Math.PI / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
    Math.cos(toRadians(lat2)) *
    Math.sin(dLon / 2) ** 2;

  const c = 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(Math.max(0, 1 - a))
  );

  return R * c;
}

export function calculateETA(
  distanceKm: number,
  prepMinutes: number
) {
  const roadDistance = distanceKm * 1.3;
  const averageSpeed = 20;
  const handlingMinutes = 5;

  const travelMinutes = Math.ceil(
    (roadDistance / averageSpeed) * 60
  );

  return {
    distance_km: Number(distanceKm.toFixed(2)),
    estimated_road_distance_km:
      Number(roadDistance.toFixed(2)),
    preparation_minutes: prepMinutes,
    travel_minutes: travelMinutes,
    handling_minutes: handlingMinutes,
    estimated_delivery_minutes:
      prepMinutes + travelMinutes + handlingMinutes
  };
}