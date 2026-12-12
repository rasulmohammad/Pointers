import { MapView } from "./MapView";
import { useLiveLocation } from "./useLiveLocation";

// Plain markup for now. Swap the button for Nikita's <Button> from src/ui when it exists.
const buttonStyle: React.CSSProperties = {
  width: "100%",
  minHeight: 56,
  fontSize: 18,
  fontWeight: 600,
  borderRadius: 12,
  border: "none",
  background: "#111",
  color: "#fff",
};

export function NearbyScreen() {
  const { status, position, error, updates, start } = useLiveLocation();

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 480, margin: "0 auto" }}>
      <MapView position={position} />

      <section style={{ padding: 16, display: "grid", gap: 12 }}>
        {status !== "live" && (
          <button type="button" style={buttonStyle} onClick={start} disabled={status === "asking"}>
            {status === "asking" ? "Finding you…" : "Show rewards near me"}
          </button>
        )}

        {status === "idle" && (
          <p style={{ margin: 0, color: "#555" }}>Your route never leaves your phone.</p>
        )}

        {error && (
          <p role="alert" style={{ margin: 0, color: "#b00020" }}>
            {error.message}
          </p>
        )}

        {position && (
          <p style={{ margin: 0, color: "#555", fontSize: 14 }} aria-live="polite">
            Accuracy about {Math.round(position.accuracy)} m · {updates} updates
          </p>
        )}
      </section>
    </main>
  );
}
