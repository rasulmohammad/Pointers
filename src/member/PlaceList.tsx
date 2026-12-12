import { Badge, PlaceCard } from "../ui/components";
import type { RankedPlace } from "../lib/ranking";
import { toPlaceCardData } from "./nearby";
import "./member.css";

interface PlaceListProps {
  rows: readonly RankedPlace[];
  onSelect?: (id: string) => void;
  selectedId?: string | null;
}

/** The ranked list under the map. Keys are place ids, so React moves rows instead of redrawing them. */
/** The DOM id of a row, so a nudge can scroll to it. */
export const rowDomId = (placeId: string) => `place-${placeId}`;

export function PlaceList({ rows, onSelect, selectedId }: PlaceListProps) {
  return (
    <ul className="ui-place-list member-list" aria-label="Places near you, best value first">
      {rows.map((r) => (
        <li
          key={r.place.id}
          id={rowDomId(r.place.id)}
          className={["member-list__row", r.ahead && "member-list__row--ahead", selectedId === r.place.id && "member-list__row--selected"]
            .filter(Boolean)
            .join(" ")}
        >
          {r.ahead && (
            <span className="member-list__ahead">
              <Badge tone="success">Ahead</Badge>
            </span>
          )}
          <PlaceCard place={toPlaceCardData(r)} compact onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}
