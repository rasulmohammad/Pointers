import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    include: ["netlify/**/*.test.ts", "lib/**/*.test.ts", "src/**/*.test.{ts,tsx}"],
  },
});
