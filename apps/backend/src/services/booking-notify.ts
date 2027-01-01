import { BOOKING_HOST_EMAILS } from "../booking-hosts.js";
import type { AppConfig } from "../config.js";

export type ReservationRow = {
  id: string;
  guest_name: string;
  guest_contact: string;
  check_in: string | Date;
  check_out: string | Date;
  check_in_time?: string | null;
  check_out_time?: string | null;
  guests: number;
  message: string | null;
  status: string;
  created_at: string | Date;
};

function formatTime12(time24: string) {
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const m = mStr ?? "00";
  if (Number.isNaN(h)) return time24;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${m} ${suffix}`;
}

function stayLabel(reservation: ReservationRow) {
  const checkIn = formatDate(reservation.check_in);
  const checkOut = formatDate(reservation.check_out);
  const inTime = formatTime12(String(reservation.check_in_time ?? "15:00"));
  const outTime = formatTime12(String(reservation.check_out_time ?? "12:00"));
  return `${checkIn} from ${inTime} → ${checkOut} by ${outTime}`;
}

const RESEND_API_URL = "https://api.resend.com/emails";

export type BookingNotifyResult = {
  hosts: boolean;
  guest: boolean;
  reason?: string;
  /** Sanitized Resend error text for admins / booking UI (no secrets). */
  errorDetail?: string;
};

export type BookingEmailConfigStatus = {
  hostRecipients: number;
  resendApiKeySet: boolean;
  resendFrom: string | null;
  ready: boolean;
};

export function bookingEmailConfigStatus(
  config: AppConfig,
): BookingEmailConfigStatus {
  const apiKey = config.RESEND_API_KEY?.trim();
  const from = config.RESEND_FROM?.trim() || null;
  const hostRecipients = config.bookingNotifyEmails.length;
  return {
    hostRecipients,
    resendApiKeySet: Boolean(apiKey),
    resendFrom: from,
    ready: hostRecipients > 0 && Boolean(apiKey) && Boolean(from),
  };
}

function resendErrorDetail(error: unknown): string | undefined {
  const text = String(error);
  const jsonStart = text.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(text.slice(jsonStart)) as { message?: string };
      if (parsed.message?.trim()) return parsed.message.trim().slice(0, 300);
    } catch {
      // fall through
    }
  }
  return text.slice(0, 300);
}

function formatDate(value: string | Date) {
  const text = value instanceof Date ? value.toISOString() : String(value);
  return text.slice(0, 10);
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function linesToHtml(lines: string[]) {
  return lines
    .map((line) =>
      line === ""
        ? "<br/>"
        : `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`,
    )
    .join("");
}

export function parseGuestEmail(contact: string): string | null {
  const trimmed = contact.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return trimmed.toLowerCase();
  const match = trimmed.match(/[^\s@]+@[^\s@]+\.[^\s@]+/);
  return match?.[0].toLowerCase() ?? null;
}

function buildHostEmail(reservation: ReservationRow) {
  const checkIn = formatDate(reservation.check_in);
  const checkOut = formatDate(reservation.check_out);
  const subject = `New booking request: ${checkIn} → ${checkOut}`;
  const lines = [
    "A new apartment reservation was submitted.",
    "",
    `Guest: ${reservation.guest_name}`,
    `Contact: ${reservation.guest_contact}`,
    `Stay: ${stayLabel(reservation)}`,
    `Guests: ${reservation.guests}`,
    `Status: ${reservation.status}`,
    `Reservation ID: ${reservation.id}`,
  ];
  if (reservation.message?.trim()) {
    lines.push("", "Message:", reservation.message.trim());
  }
  return { subject, text: lines.join("\n"), html: linesToHtml(lines) };
}

function buildGuestEmail(reservation: ReservationRow) {
  const checkIn = formatDate(reservation.check_in);
  const checkOut = formatDate(reservation.check_out);
  const subject = `We received your booking request (${checkIn} → ${checkOut})`;
  const lines = [
    `Hi ${reservation.guest_name},`,
    "",
    "Thank you — your stay request is saved. The hosts will review it and contact you to confirm check-in details.",
    "",
    `Reference: ${reservation.id}`,
    `Stay: ${stayLabel(reservation)}`,
    `Guests: ${reservation.guests}`,
    `Status: ${reservation.status}`,
    "",
    "If you need to change anything, reply to the hosts using the same contact details you provided.",
  ];
  return { subject, text: lines.join("\n"), html: linesToHtml(lines) };
}

async function sendResend(
  apiKey: string,
  from: string,
  to: string[],
  subject: string,
  text: string,
  html: string,
) {
  const response = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, text, html }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Resend API ${response.status}: ${body.slice(0, 500) || response.statusText}`,
    );
  }
}

export async function notifyBookingCreated(
  config: AppConfig,
  reservation: ReservationRow,
  log: {
    warn: (obj: object, msg?: string) => void;
    info?: (obj: object, msg?: string) => void;
  },
): Promise<BookingNotifyResult> {
  const hosts = [...BOOKING_HOST_EMAILS];

  const apiKey = config.RESEND_API_KEY?.trim();
  const from = config.RESEND_FROM?.trim();
  if (!apiKey || !from) {
    log.warn({}, "booking_notify_skipped_resend_not_configured");
    return { hosts: false, guest: false, reason: "RESEND_NOT_CONFIGURED" };
  }

  const result: BookingNotifyResult = { hosts: false, guest: false };

  const hostMail = buildHostEmail(reservation);
  let hostsDelivered = 0;
  for (const hostEmail of hosts) {
    try {
      await sendResend(
        apiKey,
        from,
        [hostEmail],
        hostMail.subject,
        hostMail.text,
        hostMail.html,
      );
      hostsDelivered += 1;
    } catch (error) {
      const detail = resendErrorDetail(error);
      log.warn(
        {
          error: String(error),
          hostEmail,
          reservationId: reservation.id,
          errorDetail: detail,
        },
        "booking_host_email_failed",
      );
      if (!result.errorDetail && detail) result.errorDetail = detail;
    }
  }
  result.hosts = hostsDelivered > 0;
  if (hostsDelivered === 0) {
    result.reason = "RESEND_SEND_FAILED";
    return result;
  }

  const guestEmail = parseGuestEmail(reservation.guest_contact);
  if (guestEmail) {
    const guestMail = buildGuestEmail(reservation);
    try {
      await sendResend(
        apiKey,
        from,
        [guestEmail],
        guestMail.subject,
        guestMail.text,
        guestMail.html,
      );
      result.guest = true;
    } catch (error) {
      const detail = resendErrorDetail(error);
      log.warn(
        {
          error: String(error),
          guestEmail,
          reservationId: reservation.id,
          errorDetail: detail,
        },
        "booking_guest_email_failed",
      );
      if (!result.errorDetail && detail) result.errorDetail = detail;
    }
  } else {
    log.warn(
      { contact: reservation.guest_contact, reservationId: reservation.id },
      "booking_guest_email_skipped_no_email",
    );
  }

  log.info?.(
    {
      reservationId: reservation.id,
      hosts: result.hosts,
      guest: result.guest,
    },
    "booking_notify_sent",
  );

  return result;
}