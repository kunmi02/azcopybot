import type { AppConfig } from "../config.js";

export type ReservationRow = {
  id: string;
  guest_name: string;
  guest_contact: string;
  check_in: string | Date;
  check_out: string | Date;
  guests: number;
  message: string | null;
  status: string;
  created_at: string | Date;
};

const RESEND_API_URL = "https://api.resend.com/emails";

export type BookingNotifyResult = {
  hosts: boolean;
  guest: boolean;
  reason?: string;
};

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
    `Dates: ${checkIn} → ${checkOut}`,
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
    `Dates: ${checkIn} → ${checkOut}`,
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
  const hosts = config.bookingNotifyEmails;
  if (hosts.length === 0) {
    log.warn({}, "booking_notify_skipped_no_recipients");
    return { hosts: false, guest: false, reason: "NO_HOST_RECIPIENTS" };
  }

  const apiKey = config.RESEND_API_KEY?.trim();
  const from = config.RESEND_FROM?.trim();
  if (!apiKey || !from) {
    log.warn({}, "booking_notify_skipped_resend_not_configured");
    return { hosts: false, guest: false, reason: "RESEND_NOT_CONFIGURED" };
  }

  const result: BookingNotifyResult = { hosts: false, guest: false };

  const hostMail = buildHostEmail(reservation);
  await sendResend(
    apiKey,
    from,
    hosts,
    hostMail.subject,
    hostMail.text,
    hostMail.html,
  );
  result.hosts = true;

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
      log.warn(
        { error: String(error), guestEmail, reservationId: reservation.id },
        "booking_guest_email_failed",
      );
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