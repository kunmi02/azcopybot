// Same-origin requests; Next.js rewrites `/api/bookings/*` to the real API (next.config.ts).
const API = "";

export type BlockedRange = {
  checkIn: string;
  checkOut: string;
  status: string;
};

export type Reservation = {
  id: string;
  guestName: string;
  guestContact: string;
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  checkOutTime: string;
  guests: number;
  message: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  notifications?: {
    hosts: boolean;
    guest: boolean;
    reason?: string;
    errorDetail?: string;
  };
};

export async function fetchBlockedRanges(from: string, to: string) {
  const res = await fetch(
    `${API}/api/bookings/blocked?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
  if (!res.ok) throw new Error("Could not load availability");
  const data = (await res.json()) as { ranges: BlockedRange[] };
  return data.ranges;
}

export function rangesOverlap(
  checkIn: string,
  checkOut: string,
  ranges: BlockedRange[],
) {
  return ranges.some((r) => r.checkIn < checkOut && r.checkOut > checkIn);
}

export async function createBooking(input: {
  guestName: string;
  guestContact: string;
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  checkOutTime: string;
  guests: number;
  message?: string;
}) {
  const res = await fetch(`${API}/api/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = String(data?.error ?? res.statusText);
    throw new Error(error);
  }
  return data.reservation as Reservation;
}

const ADMIN_TOKEN_KEY = "bookings_admin_token";

export function getAdminToken() {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string) {
  sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
}

export function clearAdminToken() {
  sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

export async function adminLogin(password: string) {
  const res = await fetch(`${API}/api/bookings/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(String(data?.error ?? "Login failed"));
  setAdminToken(data.token);
  return data.token as string;
}

async function adminFetch(path: string, init?: RequestInit) {
  const token = getAdminToken();
  if (!token) throw new Error("NOT_AUTHENTICATED");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    clearAdminToken();
    throw new Error("SESSION_EXPIRED");
  }
  if (!res.ok) throw new Error(String(data?.error ?? res.statusText));
  return data;
}

export type BookingEmailConfigStatus = {
  hostRecipients: number;
  resendApiKeySet: boolean;
  resendFrom: string | null;
  ready: boolean;
};

export async function fetchAdminReservations() {
  const data = await adminFetch("/api/bookings/admin/reservations");
  return data.reservations as Reservation[];
}

export async function fetchAdminEmailStatus() {
  const data = await adminFetch("/api/bookings/admin/email-status");
  return data.email as BookingEmailConfigStatus;
}

export async function updateReservationStatus(
  id: string,
  status: "pending" | "confirmed" | "cancelled",
) {
  const data = await adminFetch(`/api/bookings/admin/reservations/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return data.reservation as Reservation;
}