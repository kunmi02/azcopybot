export const LISTING_CONFIG: {
  title: string;
  location: string;
  pricePerNight: number;
  currency: string;
  currencySymbol: string;
  maxGuests: number;
  hostEmail: string;
  hostWhatsApp: string;
  hostPhoneDisplay: string;
  videoDriveId: string;
} = {
  title: "Modern furnished apartment",
  location: "Your city — update in listing-config.ts",
  pricePerNight: 0,
  currency: "USD",
  currencySymbol: "$",
  maxGuests: 4,
  hostEmail: "",
  hostWhatsApp: "",
  hostPhoneDisplay: "your@email.com",
  videoDriveId: "1biBRZTTWV9boq1jDE543EntAwwtJDvS_",
};

export function formatListingMoney(
  amount: number,
  symbol: string,
  pricePerNight: number,
): string {
  if (!pricePerNight) return "Price on request";
  return `${symbol}${amount.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export function nightsBetween(start: string, end: string): number {
  const a = new Date(`${start}T12:00:00`);
  const b = new Date(`${end}T12:00:00`);
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}