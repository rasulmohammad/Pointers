import { getDatabase } from "@netlify/database";
import type { Card, ErrorResponse, Partner, Place, PlacesResponse, Special } from "../../lib/contract";
import { fakePlacesResponse } from "../../lib/fakes";

const AREAS = ["chelsea-west-village"];

// GET /api/places?area=chelsea-west-village
// Returns every place in the area. Never takes a position: the phone ranks places itself.
// Fakes stay on until partners and cards are in the database. Set FAKE_PLACES=false to read the database.
export default async (req: Request): Promise<Response> => {
  const area = new URL(req.url).searchParams.get("area");
  if (!area || !AREAS.includes(area)) {
    return Response.json({ error: `area must be one of ${AREAS.join(", ")}` } satisfies ErrorResponse, {
      status: 400,
    });
  }

  if (process.env.FAKE_PLACES !== "false") {
    const response: PlacesResponse = { ...fakePlacesResponse, area, generated_at: new Date().toISOString() };
    return Response.json(response);
  }

  try {
    const { sql } = getDatabase();
    const [places, partners, specials, cards] = await Promise.all([
      sql<Place>`select id, name, address, lat, lng, cuisine, hours, health_grade, source from place order by id`,
      sql<Partner>`select place_id, bilt_points_rate, perk, perk_value_cents, accepts_bilt_cash, confirmed, source_url from partner`,
      sql<Special>`select id, card_or_partner_id, description, starts, ends, source_url from special
                   where ends is null or ends > now()`,
      sql<Card>`select id, name, earn_rates, source_url from card order by name`,
    ]);

    const partnerByPlace = new Map(partners.map((p) => [p.place_id, p]));
    const response: PlacesResponse = {
      area,
      places: places.map((p) => ({
        ...p,
        partner: partnerByPlace.get(p.id) ?? null,
        specials: specials.filter((s) => s.card_or_partner_id === p.id),
      })),
      cards,
      generated_at: new Date().toISOString(),
    };
    return Response.json(response);
  } catch (err) {
    console.error("places: database error", err);
    return Response.json({ error: "database unavailable" } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/places" };
