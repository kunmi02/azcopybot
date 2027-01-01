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
  defaultCheckInTime: string;
  defaultCheckOutTime: string;
} = {
  title: "Modern furnished apartment",
  location: "Your city — update in listing-config.ts",
  pricePerNight: 0,
  currency: "USD",
  currencySymbol: "$",
  maxGuests: 2,
  hostEmail: "",
  hostWhatsApp: "",
  hostPhoneDisplay: "your@email.com",
  videoDriveId: "1biBRZTTWV9boq1jDE543EntAwwtJDvS_",
  defaultCheckInTime: "15:00",
  defaultCheckOutTime: "12:00",
};

export function formatTime12(time24: string) {
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const min = (mStr ?? "00").slice(0, 2);
  if (Number.isNaN(h)) return time24;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${min} ${suffix}`;
}

/** Hourly steps for booking time selects (no seconds). */
export function buildBookingTimeOptions(stepMinutes = 60) {
  const options: { value: string; label: string }[] = [];
  for (let total = 0; total < 24 * 60; total += stepMinutes) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    const value = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    options.push({ value, label: formatTime12(value) });
  }
  return options;
}

export const BOOKING_TIME_OPTIONS = buildBookingTimeOptions(60);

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