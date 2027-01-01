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

function formatDate(value: string | Date) {
  const text = value instanceof Date ? value.toISOString() : String(value);
  return text.slice(0, 10);
}

function buildReservationEmail(reservation: ReservationRow) {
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
  const text = lines.join("\n");
  const html = lines
    .map((line) =>
      line === ""
        ? "<br/>"
        : `<p style="margin:0 0 8px">${escapeHtml(line)}</p>`,
    )
    .join("");
  return { subject, text, html };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export async function notifyBookingCreated(
  config: AppConfig,
  reservation: ReservationRow,
  log: { warn: (obj: object, msg?: string) => void },
) {
  const recipients = config.bookingNotifyEmails;
  if (recipients.length === 0) {
    log.warn({}, "booking_notify_skipped_no_recipients");
    return { sent: false, reason: "NO_RECIPIENTS" as const };
  }

  const apiKey = config.RESEND_API_KEY?.trim();
  const from = config.RESEND_FROM?.trim();
  if (!apiKey || !from) {
    log.warn({}, "booking_notify_skipped_resend_not_configured");
    return { sent: false, reason: "RESEND_NOT_CONFIGURED" as const };
  }

  const mail = buildReservationEmail(reservation);
  const response = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: recipients,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Resend API ${response.status}: ${body.slice(0, 500) || response.statusText}`,
    );
  }

  return { sent: true as const };
}