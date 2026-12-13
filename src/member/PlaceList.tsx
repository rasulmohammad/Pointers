import { Badge, PlaceCard } from "../ui/components";
import { ReorderList } from "../ui/ReorderList";
import type { RankedPlace } from "../lib/ranking";
import { toPlaceCardData } from "./nearby";
import "./member.css";

interface PlaceListProps {
  rows: readonly RankedPlace[];
  onSelect?: (id: string) => void;
  selectedId?: string | null;
}

/** The DOM id of a row, so a nudge can scroll to it. */
export const rowDomId = (placeId: string) => `place-${placeId}`;

const getKey = (r: RankedPlace) => r.place.id;

/** The ranked list under the map. Rows glide to their new place when the order changes (Nikita's ReorderList). */
export function PlaceList({ rows, onSelect, selectedId }: PlaceListProps) {
  return (
    <ReorderList
      className="ui-place-list member-list"
      label="Places near you, best value first"
      items={rows}
      getKey={getKey}
      renderItem={(r) => (
        <div
          id={rowDomId(r.place.id)}
          className={["member-list__row", selectedId === r.place.id && "member-list__row--selected"].filter(Boolean).join(" ")}
        >
          {r.ahead && (
            <span className="member-list__ahead">
              <Badge tone="success">Ahead</Badge>
            </span>
          )}
          <PlaceCard place={toPlaceCardData(r)} compact onSelect={onSelect} />
        </div>
      )}
    />
  );
}
