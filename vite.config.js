import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The app reads static data files under public/data/ produced by `npm run
// fetch`; there is no proxy to the API. `base: "/"` because pages are served
// from nested paths like /men/team/duke/.
export default defineConfig({
  plugins: [react()],
  base: "/",
  server: { port: Number(process.env.PORT) || 5175 },
});
