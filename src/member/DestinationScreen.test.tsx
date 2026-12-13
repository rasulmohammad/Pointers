import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { fakePlacesResponse } from "../../lib/fakes";
import { DESTINATION_LABEL, DestinationScreen } from "./DestinationScreen";

// Leaflet needs a browser window. The test checks the screen, not the map.
vi.mock("./MapView", () => ({ MapView: () => <div data-testid="map" /> }));

const noop = () => {};

function render(places: Parameters<typeof DestinationScreen>[0]["places"]) {
  return renderToStaticMarkup(<DestinationScreen places={places} onOpenSettings={noop} />);
}

describe("DestinationScreen", () => {
  const ready = { status: "ready" as const, data: fakePlacesResponse, retry: noop };

  it("shows the exact destination label", () => {
    const html = render(ready);
    expect(DESTINATION_LABEL).toBe("Type in your destination so we can find places for rewards in the area");
    expect(html).toContain(`>${DESTINATION_LABEL}</label>`);
    expect(html).toContain("Find places");
  });

  it("shows the Turn on button and the crossed-out map", () => {
    const html = render(ready);
    expect(html).toMatch(/<button[^>]*>Turn on<\/button>/);
    expect(html).toContain("destination__veil");
    expect(html).toContain("Live rewards are off");
  });

  it("shows no place rows and no skeleton before a destination", () => {
    const html = render(ready);
    expect(html).not.toContain("ui-place-list");
    for (const p of fakePlacesResponse.places) expect(html).not.toContain(p.name.replaceAll("'", "&#x27;"));
    expect(render({ status: "loading", retry: noop })).not.toContain("ui-skeleton");
  });

  it("shows the load error", () => {
    const html = render({ status: "error", message: "We could not load places.", retry: noop });
    expect(html).toContain("We could not load places.");
  });
});
