import { query } from "../../../lib/db";
import { getUserId } from "../../../lib/auth";
import {
  calculateDistance,
  calculateETA
} from "../../../lib/eta";

type Address = {
  latitude: number;
  longitude: number;
  city: string;
};

type Restaurant = {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  prep_minutes: number;
  city: string;
  is_open: boolean;
};

export async function GET(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const url = new URL(request.url);
    const addressId = url.searchParams.get("address_id");

    if (!addressId) {
      return Response.json(
        { error: "Address ID is required" },
        { status: 400 }
      );
    }

    const addresses = await query<Address>(
      `SELECT latitude, longitude, city
       FROM addresses
       WHERE id = $1 AND user_id = $2`,
      [addressId, userId]
    );

    if (!addresses.length) {
      return Response.json(
        { error: "Address not found" },
        { status: 404 }
      );
    }

    const restaurants = await query<Restaurant>(
      `SELECT r.id, r.name, r.latitude,
              r.longitude, r.city, r.is_open,
              MAX(d.prep_minutes) AS prep_minutes
       FROM carts c
       JOIN cart_items ci ON ci.cart_id = c.id
       JOIN dishes d ON d.id = ci.dish_id
       JOIN restaurants r ON r.id = d.restaurant_id
       WHERE c.user_id = $1
       GROUP BY r.id, r.name, r.latitude,
                r.longitude, r.city, r.is_open`,
      [userId]
    );

    if (!restaurants.length) {
      return Response.json(
        { error: "Cart is empty" },
        { status: 400 }
      );
    }

    const address = addresses[0];

    const estimates = [];

    for (const restaurant of restaurants) {
      if (
        !restaurant.is_open ||
        restaurant.city !== address.city ||
        restaurant.latitude === null ||
        restaurant.longitude === null
      ) {
        return Response.json(
          { error: "Delivery unavailable for restaurant" },
          { status: 400 }
        );
      }

      const distance = calculateDistance(
        restaurant.latitude,
        restaurant.longitude,
        address.latitude,
        address.longitude
      );

      estimates.push({
        restaurant_id: restaurant.id,
        restaurant_name: restaurant.name,
        ...calculateETA(
          distance,
          restaurant.prep_minutes
        )
      });
    }

    return Response.json(
      {
        address_id: addressId,
        restaurants: estimates,
        estimated_delivery_minutes: Math.max(
          ...estimates.map(
            e => e.estimated_delivery_minutes
          )
        ),
        estimate_type: "approximate"
      },
      { headers: { "Cache-Control": "no-store" } }
    );

  } catch {
    return Response.json(
      { error: "Failed to calculate ETA" },
      { status: 500 }
    );
  }
}