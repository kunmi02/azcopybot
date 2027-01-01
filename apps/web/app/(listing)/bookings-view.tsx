"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  createBooking,
  fetchBlockedRanges,
  rangesOverlap,
  type BlockedRange,
} from "./bookings-api";
import {
  BOOKING_TIME_OPTIONS,
  LISTING_CONFIG,
  formatListingMoney,
  formatTime12,
  nightsBetween,
} from "./listing-config";
import { LISTING_IMAGES, buildListingMedia } from "./listing-media";
import { MediaLightbox } from "./media-lightbox";

const TODAY = new Date().toISOString().slice(0, 10);

const VIDEO = {
  type: "video" as const,
  title: "Apartment video tour",
  embedUrl: `https://drive.google.com/file/d/${LISTING_CONFIG.videoDriveId}/preview`,
  viewUrl: `https://drive.google.com/file/d/${LISTING_CONFIG.videoDriveId}/view?usp=sharing`,
};

const MEDIA = buildListingMedia(VIDEO);

const AMENITIES = [
  {
    icon: "🍳",
    title: "Equipped kitchen",
    text: "Pots, pans, utensils, plates, glasses, and cutlery — everything you need to shop and prepare your own meals.",
  },
  { icon: "❄️", title: "Air conditioning", text: "Wall-mounted unit, year-round comfort." },
  { icon: "📺", title: "Smart TV & lounge", text: "Sectional sofa and wall-mounted TV." },
  { icon: "🌙", title: "Blackout curtains", text: "Floor-to-ceiling drapes for deep sleep." },
  { icon: "💻", title: "Work-friendly", text: "Lounge space for laptop and remote days." },
  { icon: "✨", title: "Clean & minimal", text: "Neutral tones, tiled floors, calm lighting." },
  { icon: "🔑", title: "Hosted stay", text: "Request dates; we confirm check-in details." },
];

export default function BookingsPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [successBody, setSuccessBody] = useState("");
  const [checkin, setCheckin] = useState("");
  const [checkout, setCheckout] = useState("");
  const [checkinTime, setCheckinTime] = useState(LISTING_CONFIG.defaultCheckInTime);
  const [checkoutTime, setCheckoutTime] = useState(LISTING_CONFIG.defaultCheckOutTime);
  const [guests, setGuests] = useState("2");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [blockedRanges, setBlockedRanges] = useState<BlockedRange[]>([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const priceLabel = useMemo(
    () =>
      formatListingMoney(
        LISTING_CONFIG.pricePerNight,
        LISTING_CONFIG.currencySymbol,
        LISTING_CONFIG.pricePerNight,
      ),
    [],
  );

  const nightsSummary = useMemo(() => {
    if (!checkin || !checkout) return null;
    const nights = nightsBetween(checkin, checkout);
    if (nights <= 0) return null;
    let text = `${nights} night${nights === 1 ? "" : "s"}`;
    if (LISTING_CONFIG.pricePerNight) {
      const total = nights * LISTING_CONFIG.pricePerNight;
      text += ` · ${formatListingMoney(total, LISTING_CONFIG.currencySymbol, LISTING_CONFIG.pricePerNight)} ${LISTING_CONFIG.currency} est.`;
    }
    return text;
  }, [checkin, checkout]);

  const datesUnavailable =
    checkin && checkout && nightsBetween(checkin, checkout) > 0
      ? rangesOverlap(checkin, checkout, blockedRanges)
      : false;

  useEffect(() => {
    const root = rootRef.current?.closest(".listing-root");
    if (!root) return;
    root.classList.toggle("nav-open", navOpen);
  }, [navOpen]);

  useEffect(() => {
    if (!checkin || !checkout) return;
    const yearAhead = new Date(checkin);
    yearAhead.setFullYear(yearAhead.getFullYear() + 1);
    fetchBlockedRanges(checkin, yearAhead.toISOString().slice(0, 10))
      .then(setBlockedRanges)
      .catch(() => setBlockedRanges([]));
  }, [checkin, checkout]);

  function closeMobileNav() {
    setNavOpen(false);
  }

  function openLightbox(index: number) {
    setLightboxIndex(index);
    setLightboxOpen(true);
  }

  function showSuccess(body: string) {
    setSuccessBody(body);
    dialogRef.current?.showModal();
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const form = e.currentTarget;
    const data = new FormData(form);
    const inDate = String(data.get("checkin"));
    const outDate = String(data.get("checkout"));
    const inTime = String(data.get("checkinTime"));
    const outTime = String(data.get("checkoutTime"));
    const nights = nightsBetween(inDate, outDate);
    if (nights <= 0) {
      setFormError("Check-out must be after check-in.");
      return;
    }
    if (rangesOverlap(inDate, outDate, blockedRanges)) {
      setFormError("Those dates are no longer available.");
      return;
    }

    setSubmitting(true);
    try {
      const reservation = await createBooking({
        guestName: String(data.get("name")),
        guestContact: String(data.get("contact")),
        checkIn: inDate,
        checkOut: outDate,
        checkInTime: inTime,
        checkOutTime: outTime,
        guests: Number(data.get("guests")),
        message: String(data.get("message") ?? ""),
      });
      const notify = reservation.notifications;
      const emailNotes: string[] = [];
      if (notify?.hosts) emailNotes.push("Hosts notified by email.");
      else if (notify?.reason === "RESEND_NOT_CONFIGURED") {
        emailNotes.push(
          "Request saved — Resend is not configured on the API server (set RESEND_API_KEY and RESEND_FROM on the backend in Coolify, then redeploy).",
        );
      } else if (notify?.reason === "RESEND_SEND_FAILED") {
        const detail = notify.errorDetail?.trim();
        emailNotes.push(
          detail
            ? `Request saved — email could not be sent: ${detail}`
            : "Request saved — email could not be sent (check API logs / Resend domain verification).",
        );
      }
      if (notify?.guest) emailNotes.push("Confirmation sent to your inbox.");
      showSuccess(
        [
          `Booking received`,
          "",
          `Ref: ${reservation.id}`,
          `${reservation.checkIn} from ${formatTime12(reservation.checkInTime)} → ${reservation.checkOut} by ${formatTime12(reservation.checkOutTime)} · ${reservation.guests} guests`,
          "",
          ...emailNotes,
        ].join("\n"),
      );
      form.reset();
      setCheckin("");
      setCheckout("");
    } catch (error) {
      const code = error instanceof Error ? error.message : "REQUEST_FAILED";
      if (code === "DATES_NOT_AVAILABLE") {
        setFormError("Those dates were just booked. Please choose others.");
      } else {
        setFormError("Could not submit. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const footerContact = LISTING_CONFIG.hostEmail
    ? { href: `mailto:${LISTING_CONFIG.hostEmail}`, label: LISTING_CONFIG.hostEmail }
    : { href: "#book", label: LISTING_CONFIG.hostPhoneDisplay };

  const [img0, img1] = LISTING_IMAGES;
  const videoIndex = LISTING_IMAGES.length;

  return (
    <div ref={rootRef} className="listing-page">
      <header className="site-header">
        <a className="logo" href="/">
          Stay<span>Listed</span>
        </a>
        <nav className="nav" aria-label="Page sections">
          <a href="#gallery" onClick={closeMobileNav}>
            Gallery
          </a>
          <a href="#about" onClick={closeMobileNav}>
            About
          </a>
          <a href="#amenities" onClick={closeMobileNav}>
            Amenities
          </a>
          <a className="nav-cta" href="#book" onClick={closeMobileNav}>
            Reserve
          </a>
        </nav>
        <button
          type="button"
          className="menu-toggle"
          aria-label={navOpen ? "Close menu" : "Open menu"}
          aria-expanded={navOpen}
          onClick={() => setNavOpen((o) => !o)}
        >
          <span />
          <span />
        </button>
      </header>

      <main className="listing-shell">
        <section className="listing-intro" id="about">
          <div className="listing-intro-text">
            <p className="eyebrow">{LISTING_CONFIG.location}</p>
            <h1>{LISTING_CONFIG.title}</h1>
            <p className="lead">
              A calm, furnished apartment with a generous lounge, cool air when you need it, and
              a full video walkthrough. One home, one standard of care — book your dates below.
            </p>
            <ul className="listing-highlights">
              <li>{priceLabel} / night</li>
              <li>Up to {LISTING_CONFIG.maxGuests} guests</li>
              <li>Instant availability check</li>
            </ul>
          </div>
          <div className="listing-intro-cta hide-desktop">
            <a className="btn-primary" href="#book">
              Check availability
            </a>
          </div>
        </section>

        <section className="gallery-hero" id="gallery" aria-label="Photos and tour">
          <div className="gallery-hero-grid">
            <button
              type="button"
              className={
                lightboxIndex === videoIndex
                  ? "gallery-hero-main gallery-hero-main-video"
                  : "gallery-hero-main"
              }
              onClick={() => openLightbox(lightboxIndex)}
              aria-label="Open full-size gallery"
            >
              <img
                src={
                  lightboxIndex < LISTING_IMAGES.length
                    ? LISTING_IMAGES[lightboxIndex]!.src
                    : (img1?.src ?? img0?.src ?? "")
                }
                alt={
                  lightboxIndex < LISTING_IMAGES.length
                    ? LISTING_IMAGES[lightboxIndex]!.alt
                    : "Video tour preview"
                }
              />
              {lightboxIndex === videoIndex ? (
                <span className="gallery-hero-play" aria-hidden>
                  ▶ Video tour
                </span>
              ) : null}
            </button>
            <h2 className="visually-hidden">Photo thumbnails</h2>
            <ul className="gallery-hero-thumbs">
              {LISTING_IMAGES.map((image, index) => (
                <li key={image.src}>
                  <button
                    type="button"
                    className={
                      index === lightboxIndex ? "gallery-thumb is-active" : "gallery-thumb"
                    }
                    onClick={() => openLightbox(index)}
                    aria-label={`View photo ${index + 1}`}
                  >
                    <img src={image.src} alt="" />
                  </button>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  className={
                    lightboxIndex === videoIndex
                      ? "gallery-thumb gallery-thumb-video is-active"
                      : "gallery-thumb gallery-thumb-video"
                  }
                  onClick={() => openLightbox(videoIndex)}
                  aria-label="Play video tour"
                >
                  <img src={img1?.src ?? img0?.src} alt="" aria-hidden />
                  <span className="gallery-thumb-play" aria-hidden>
                    ▶
                  </span>
                </button>
              </li>
            </ul>
          </div>
          <button
            type="button"
            className="gallery-show-all"
            onClick={() => openLightbox(0)}
          >
            Show all photos &amp; video
          </button>
        </section>

        <div className="listing-body">
          <div className="listing-main">
            <section className="story-card">
              <h2>The space</h2>
              <p>
                Open living area with sectional seating, wall-mounted TV, and blackout curtains
                across the windows. Tiled floors, uncluttered layout, and space to spread out with
                a laptop — whether you&apos;re visiting for a weekend or staying a while.
              </p>
              <button
                type="button"
                className="text-link"
                onClick={() => openLightbox(videoIndex)}
              >
                Watch the video tour →
              </button>
            </section>

            <section className="amenities-section" id="amenities">
              <h2>Amenities</h2>
              <ul className="amenity-grid">
                {AMENITIES.map((a) => (
                  <li key={a.title}>
                    <span className="amenity-icon" aria-hidden>
                      {a.icon}
                    </span>
                    <div>
                      <strong>{a.title}</strong>
                      <p>{a.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="house-rules">
              <h2>House rules</h2>
              <ul>
                <li>No smoking inside.</li>
                <li>Quiet hours from 10&nbsp;p.m.</li>
                <li>Government ID may be required before arrival.</li>
              </ul>
            </section>
          </div>

          <aside className="booking-panel" id="book">
            <div className="booking-card">
              <div className="booking-card-head">
                <p className="booking-price">
                  <span>{priceLabel}</span>
                  <small>/ night</small>
                </p>
                <p className="booking-card-sub">You won&apos;t be charged yet</p>
              </div>
              <form className="booking-form" onSubmit={onSubmit}>
                <div className="booking-stay-grid">
                  <label className="booking-stay-field">
                    Check-in date
                    <input
                      type="date"
                      name="checkin"
                      required
                      min={TODAY}
                      value={checkin}
                      onChange={(e) => setCheckin(e.target.value)}
                    />
                  </label>
                  <label className="booking-stay-field">
                    Check-in time
                    <select
                      name="checkinTime"
                      required
                      value={checkinTime}
                      onChange={(e) => setCheckinTime(e.target.value)}
                    >
                      {BOOKING_TIME_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <span className="field-hint">Standard 3:00 PM</span>
                  </label>
                  <label className="booking-stay-field">
                    Check-out date
                    <input
                      type="date"
                      name="checkout"
                      required
                      min={checkin || TODAY}
                      value={checkout}
                      onChange={(e) => setCheckout(e.target.value)}
                    />
                  </label>
                  <label className="booking-stay-field">
                    Check-out time
                    <select
                      name="checkoutTime"
                      required
                      value={checkoutTime}
                      onChange={(e) => setCheckoutTime(e.target.value)}
                    >
                      {BOOKING_TIME_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <span className="field-hint">Standard 12:00 PM</span>
                  </label>
                </div>
                <label>
                  Guests <span className="optional">(max {LISTING_CONFIG.maxGuests})</span>
                  <select
                    name="guests"
                    required
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                  >
                    {Array.from({ length: LISTING_CONFIG.maxGuests }, (_, i) => {
                      const n = i + 1;
                      return (
                        <option key={n} value={n}>
                          {n} guest{n === 1 ? "" : "s"}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <label>
                  Full name
                  <input type="text" name="name" autoComplete="name" required />
                </label>
                <label>
                  Email
                  <input type="email" name="contact" required autoComplete="email" />
                </label>
                <label>
                  Note <span className="optional">(optional)</span>
                  <textarea name="message" rows={2} placeholder="Arrival time, questions…" />
                </label>
                {nightsSummary ? <p className="nights-summary">{nightsSummary}</p> : null}
                {datesUnavailable ? (
                  <p className="form-error">Dates overlap an existing booking.</p>
                ) : null}
                {formError ? <p className="form-error">{formError}</p> : null}
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting || datesUnavailable}
                >
                  {submitting ? "Sending…" : "Request to book"}
                </button>
              </form>
            </div>
          </aside>
        </div>
      </main>

      <div className="mobile-book-bar hide-desktop">
        <div>
          <strong>{priceLabel}</strong>
          <span>/ night</span>
        </div>
        <a className="btn-primary" href="#book">
          Reserve
        </a>
      </div>

      <footer className="site-footer">
        <p>
          Questions? <a href={footerContact.href}>{footerContact.label}</a>
        </p>
      </footer>

      <MediaLightbox
        items={MEDIA}
        index={lightboxIndex}
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        onIndexChange={setLightboxIndex}
      />

      <dialog ref={dialogRef} className="dialog">
        <h3 className="dialog-title">Request received</h3>
        <textarea readOnly rows={6} value={successBody} onChange={() => undefined} />
        <button type="button" className="btn-primary" onClick={() => dialogRef.current?.close()}>
          Done
        </button>
      </dialog>
    </div>
  );
}