import { Badge, PlaceCard } from "../ui/components";
import type { RankedPlace } from "../lib/ranking";
import { toPlaceCardData } from "./nearby";
import "./member.css";

interface PlaceListProps {
  rows: readonly RankedPlace[];
  onSelect?: (id: string) => void;
}

/** The ranked list under the map. Keys are place ids, so React moves rows instead of redrawing them. */
export function PlaceList({ rows, onSelect }: PlaceListProps) {
  return (
    <ul className="ui-place-list member-list" aria-label="Places near you, best value first">
      {rows.map((r) => (
        <li key={r.place.id} className={r.ahead ? "member-list__row member-list__row--ahead" : "member-list__row"}>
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
