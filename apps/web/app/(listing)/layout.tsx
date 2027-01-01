import "../listing.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "Bookings — Modern Apartment",
  description:
    "Modern furnished apartment — bright living space, air conditioning, and video tour. Request your stay dates.",
};

export default function ListingLayout({ children }: { children: ReactNode }) {
  return <div className="listing-root">{children}</div>;
}