import { afterEach, describe, expect, it, vi } from "vitest";
import { onPosition, startLiveLocation, subscribe, type GeoPoint } from "./location";

const point: GeoPoint = { lat: 40.7424, lng: -74.0061, accuracy: 8, timestamp: 1, source: "replay" };

describe("position stream", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends each position to every listener", () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = subscribe(a);
    const offB = subscribe(b);
    onPosition(point);
    expect(a).toHaveBeenCalledWith(point);
    expect(b).toHaveBeenCalledWith(point);
    offA();
    offB();
  });

  it("stops sending after unsubscribe", () => {
    const a = vi.fn();
    const off = subscribe(a);
    off();
    onPosition(point);
    expect(a).not.toHaveBeenCalled();
  });

  it("starts watchPosition with high accuracy and sends live points into the stream", () => {
    const clearWatch = vi.fn();
    const watchPosition = vi.fn((success: PositionCallback, _error: PositionErrorCallback, options: PositionOptions) => {
      expect(options.enableHighAccuracy).toBe(true);
      success({
        coords: { latitude: 40.74, longitude: -74.0, accuracy: 12 },
        timestamp: 42,
      } as GeolocationPosition);
      return 7;
    });
    vi.stubGlobal("window", { isSecureContext: true });
    vi.stubGlobal("navigator", { geolocation: { watchPosition, clearWatch } });

    const seen: GeoPoint[] = [];
    const off = subscribe((p) => seen.push(p));
    const stop = startLiveLocation(() => {});
    stop();
    off();

    expect(watchPosition).toHaveBeenCalledOnce();
    expect(seen).toEqual([{ lat: 40.74, lng: -74.0, accuracy: 12, timestamp: 42, source: "live" }]);
    expect(clearWatch).toHaveBeenCalledWith(7);
  });

  it("reports an error and does not watch on plain HTTP", () => {
    const watchPosition = vi.fn();
    vi.stubGlobal("window", { isSecureContext: false });
    vi.stubGlobal("navigator", { geolocation: { watchPosition, clearWatch: vi.fn() } });
    const onError = vi.fn();
    startLiveLocation(onError);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: "insecure" }));
    expect(watchPosition).not.toHaveBeenCalled();
  });
});
