import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import type { Database } from "../db.js";
import { notifyBookingCreated } from "./booking-notify.js";

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

const createSchema = z.object({
  guestName: z.string().trim().min(2).max(120),
  guestContact: z.string().trim().min(3).max(200),
  checkIn: z.string().regex(dateRe),
  checkOut: z.string().regex(dateRe),
  guests: z.coerce.number().int().min(1).max(20),
  message: z.string().trim().max(2000).optional(),
});

export type ReservationService = ReturnType<typeof createReservationService>;

export function createReservationService(
  db: Database,
  config: AppConfig,
  log: { warn: (obj: object, msg?: string) => void },
) {
  return {
    async getBlockedRanges(from: string, to: string) {
      if (!dateRe.test(from) || !dateRe.test(to) || from >= to) {
        throw Object.assign(new Error("INVALID_DATE_RANGE"), { statusCode: 400 });
      }
      return db.listBlockedStayRanges(from, to);
    },

    async create(body: unknown) {
      const parsed = createSchema.safeParse(body);
      if (!parsed.success) {
        throw Object.assign(new Error("INVALID_REQUEST"), { statusCode: 400 });
      }
      const { guestName, guestContact, checkIn, checkOut, guests, message } =
        parsed.data;

      if (checkOut <= checkIn) {
        throw Object.assign(new Error("CHECKOUT_MUST_BE_AFTER_CHECKIN"), {
          statusCode: 400,
        });
      }

      const today = new Date().toISOString().slice(0, 10);
      if (checkIn < today) {
        throw Object.assign(new Error("CHECKIN_IN_PAST"), { statusCode: 400 });
      }

      const result = await db.createReservation({
        id: randomUUID(),
        guestName,
        guestContact,
        checkIn,
        checkOut,
        guests,
        message: message?.trim() ? message.trim() : null,
      });

      if (!result.ok) {
        throw Object.assign(new Error(result.reason), { statusCode: 409 });
      }

      let notifications: {
        hosts: boolean;
        guest: boolean;
        reason?: string;
      } = { hosts: false, guest: false };
      try {
        notifications = await notifyBookingCreated(
          config,
          result.reservation,
          log,
        );
      } catch (error) {
        log.warn(
          { error: String(error), reservationId: result.reservation.id },
          "booking_notify_failed",
        );
        notifications.reason = "RESEND_SEND_FAILED";
      }

      return {
        ...publicReservation(result.reservation),
        notifications,
      };
    },

    async listAll(limit?: number) {
      const rows = await db.listReservations(limit);
      return rows.map(publicReservation);
    },

    async setStatus(
      id: string,
      status: "pending" | "confirmed" | "cancelled",
    ) {
      if (status === "confirmed") {
        const row = await db.getReservationById(id);
        if (!row) return null;
        const overlaps = await db.listActiveReservationOverlaps(
          String(row.check_in).slice(0, 10),
          String(row.check_out).slice(0, 10),
        );
        const other = overlaps.find((o) => o.id !== id);
        if (other) {
          throw Object.assign(new Error("DATES_NOT_AVAILABLE"), {
            statusCode: 409,
          });
        }
      }
      const updated = await db.updateReservationStatus(id, status);
      return updated ? publicReservation(updated) : null;
    },
  };
}

function publicReservation(row: any) {
  return {
    id: row.id,
    guestName: row.guest_name,
    guestContact: row.guest_contact,
    checkIn: String(row.check_in).slice(0, 10),
    checkOut: String(row.check_out).slice(0, 10),
    guests: Number(row.guests),
    message: row.message ?? null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}