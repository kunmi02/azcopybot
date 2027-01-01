import type { NextConfig } from "next";

const bookingApiBase = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
).replace(/\/$/, "");

const config: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [
      {
        source: "/api/bookings/:path*",
        destination: `${bookingApiBase}/api/bookings/:path*`,
      },
    ];
  },
};

export default config;