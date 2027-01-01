"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  createBooking,
  fetchBlockedRanges,
  rangesOverlap,
  type BlockedRange,
} from "./bookings-api";
import {
  LISTING_CONFIG,
  formatListingMoney,
  nightsBetween,
} from "./listing-config";

const TODAY = new Date().toISOString().slice(0, 10);

export default function BookingsPage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [successBody, setSuccessBody] = useState("");
  const [checkin, setCheckin] = useState("");
  const [checkout, setCheckout] = useState("");
  const [guests, setGuests] = useState("2");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [blockedRanges, setBlockedRanges] = useState<BlockedRange[]>([]);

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
      text += ` · estimated ${formatListingMoney(total, LISTING_CONFIG.currencySymbol, LISTING_CONFIG.pricePerNight)} ${LISTING_CONFIG.currency} total`;
    }
    return text;
  }, [checkin, checkout]);

  useEffect(() => {
    const root = rootRef.current?.closest(".listing-root");
    if (!root) return;
    root.classList.toggle("nav-open", navOpen);
  }, [navOpen]);

  function closeMobileNav() {
    setNavOpen(false);
  }

  useEffect(() => {
    if (!checkin || !checkout) return;
    const yearAhead = new Date(checkin);
    yearAhead.setFullYear(yearAhead.getFullYear() + 1);
    const to = yearAhead.toISOString().slice(0, 10);
    fetchBlockedRanges(checkin, to)
      .then(setBlockedRanges)
      .catch(() => setBlockedRanges([]));
  }, [checkin, checkout]);

  const datesUnavailable =
    checkin && checkout && nightsBetween(checkin, checkout) > 0
      ? rangesOverlap(checkin, checkout, blockedRanges)
      : false;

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
    const nights = nightsBetween(inDate, outDate);
    if (nights <= 0) {
      setFormError("Check-out must be after check-in.");
      return;
    }
    if (rangesOverlap(inDate, outDate, blockedRanges)) {
      setFormError("Those dates are no longer available. Please choose different dates.");
      return;
    }

    setSubmitting(true);
    try {
      const reservation = await createBooking({
        guestName: String(data.get("name")),
        guestContact: String(data.get("contact")),
        checkIn: inDate,
        checkOut: outDate,
        guests: Number(data.get("guests")),
        message: String(data.get("message") ?? ""),
      });
      const notify = reservation.notifications;
      const emailNotes: string[] = [];
      if (notify?.hosts) {
        emailNotes.push("Hosts have been notified by email.");
      } else if (notify?.reason === "RESEND_NOT_CONFIGURED") {
        emailNotes.push(
          "Email is not configured on the server yet — your request is still saved.",
        );
      }
      if (notify?.guest) {
        emailNotes.push("A confirmation was sent to your email address.");
      } else if (!notify?.hosts) {
        emailNotes.push("");
      } else {
        emailNotes.push(
          "Add a valid email in the contact field to receive a confirmation copy.",
        );
      }
      const body = [
        `Booking received — ${LISTING_CONFIG.title}`,
        "",
        `Reference: ${reservation.id}`,
        `Dates: ${reservation.checkIn} → ${reservation.checkOut}`,
        `Guests: ${reservation.guests}`,
        `Status: ${reservation.status}`,
        "",
        ...emailNotes,
      ].join("\n");
      showSuccess(body);
      form.reset();
      setCheckin("");
      setCheckout("");
    } catch (error) {
      const code = error instanceof Error ? error.message : "REQUEST_FAILED";
      if (code === "DATES_NOT_AVAILABLE") {
        setFormError("Those dates just got booked. Please pick different dates.");
        fetchBlockedRanges(inDate, outDate)
          .then(setBlockedRanges)
          .catch(() => undefined);
      } else {
        setFormError("Could not submit your request. Please try again or contact the host.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const footerContact = LISTING_CONFIG.hostEmail
    ? { href: `mailto:${LISTING_CONFIG.hostEmail}`, label: LISTING_CONFIG.hostEmail }
    : { href: "#book", label: LISTING_CONFIG.hostPhoneDisplay };

  const videoPreview = `https://drive.google.com/file/d/${LISTING_CONFIG.videoDriveId}/preview`;
  const videoView = `https://drive.google.com/file/d/${LISTING_CONFIG.videoDriveId}/view?usp=sharing`;

  return (
    <div ref={rootRef}>
      <header className="site-header">
        <a className="logo" href="/">
          Stay<span>Listed</span>
        </a>
        <nav className="nav" aria-label="Page sections">
          <a href="#gallery" onClick={closeMobileNav}>
            Photos
          </a>
          <a href="#tour" onClick={closeMobileNav}>
            Video tour
          </a>
          <a href="#amenities" onClick={closeMobileNav}>
            Amenities
          </a>
          <a className="nav-cta" href="#book" onClick={closeMobileNav}>
            Book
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

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">{LISTING_CONFIG.location}</p>
            <h1>Calm, modern living — ready for your dates</h1>
            <p className="lead">
              Spacious lounge with sectional seating, blackout curtains, and cool
              air when you need it. Watch the walkthrough below, then send a
              booking request in one step.
            </p>
            <div className="hero-meta">
              <div className="meta-pill">
                <strong>{priceLabel}</strong>
                <span>per night</span>
              </div>
              <div className="meta-pill">
                <strong>{LISTING_CONFIG.maxGuests}</strong>
                <span>guests max</span>
              </div>
              <div className="meta-pill">
                <strong>Self check-in</strong>
                <span>on approval</span>
              </div>
            </div>
          </div>
          <div className="hero-gallery" id="gallery">
            <figure className="gallery-main">
              <img
                src="/listing/living-1.jpg"
                alt="Bright living room with beige sectional sofa and TV"
                width={1200}
                height={900}
              />
            </figure>
            <figure className="gallery-secondary">
              <img
                src="/listing/living-2.jpg"
                alt="Living area view with air conditioning and curated decor"
                width={800}
                height={600}
              />
            </figure>
          </div>
        </section>

        <section className="tour" id="tour">
          <div className="section-head">
            <h2>Video tour</h2>
            <p>Full walkthrough of the apartment — same space as in the photos.</p>
          </div>
          <div className="video-wrap">
            <iframe src={videoPreview} title="Apartment video tour" allow="autoplay" allowFullScreen />
          </div>
          <p className="video-fallback">
            <a href={videoView} target="_blank" rel="noopener noreferrer">
              Open tour in Google Drive
            </a>{" "}
            if the player does not load.
          </p>
        </section>

        <div className="content-grid">
          <section className="amenities" id="amenities">
            <div className="section-head">
              <h2>What you get</h2>
              <p>Everything visible in the photos is included for your stay.</p>
            </div>
            <ul className="amenity-list">
              <li>
                <span className="icon" aria-hidden>
                  ❄️
                </span>
                <div>
                  <strong>Air conditioning</strong>
                  <p>Wall-mounted unit for comfortable temperature year-round.</p>
                </div>
              </li>
              <li>
                <span className="icon" aria-hidden>
                  📺
                </span>
                <div>
                  <strong>Smart TV &amp; lounge</strong>
                  <p>Large sectional sofa and wall-mounted TV in an uncluttered layout.</p>
                </div>
              </li>
              <li>
                <span className="icon" aria-hidden>
                  🌙
                </span>
                <div>
                  <strong>Blackout curtains</strong>
                  <p>Floor-to-ceiling drapes for privacy and restful sleep.</p>
                </div>
              </li>
              <li>
                <span className="icon" aria-hidden>
                  💻
                </span>
                <div>
                  <strong>Work-friendly space</strong>
                  <p>Room for a laptop on the chaise — ideal for remote days.</p>
                </div>
              </li>
              <li>
                <span className="icon" aria-hidden>
                  ✨
                </span>
                <div>
                  <strong>Clean &amp; minimal</strong>
                  <p>Neutral palette, tiled floors, and thoughtful lighting.</p>
                </div>
              </li>
              <li>
                <span className="icon" aria-hidden>
                  🔑
                </span>
                <div>
                  <strong>Flexible booking</strong>
                  <p>Send your dates; we confirm availability and check-in details.</p>
                </div>
              </li>
            </ul>

            <div className="house-rules">
              <h3>Good to know</h3>
              <ul>
                <li>No smoking inside the apartment.</li>
                <li>Quiet hours after 10&nbsp;p.m.</li>
                <li>Photo ID may be required before arrival.</li>
              </ul>
            </div>
          </section>

          <aside className="booking-panel" id="book">
            <div className="booking-card">
              <p className="booking-price">
                <span>{priceLabel}</span>
                <small>per night</small>
              </p>
              <form className="booking-form" onSubmit={onSubmit}>
                <label>
                  Check-in
                  <input
                    type="date"
                    name="checkin"
                    required
                    min={TODAY}
                    value={checkin}
                    onChange={(e) => setCheckin(e.target.value)}
                  />
                </label>
                <label>
                  Check-out
                  <input
                    type="date"
                    name="checkout"
                    required
                    min={checkin || TODAY}
                    value={checkout}
                    onChange={(e) => setCheckout(e.target.value)}
                  />
                </label>
                <label>
                  Guests
                  <select
                    name="guests"
                    required
                    value={guests}
                    onChange={(e) => setGuests(e.target.value)}
                  >
                    <option value="1">1 guest</option>
                    <option value="2">2 guests</option>
                    <option value="3">3 guests</option>
                    <option value="4">4 guests</option>
                  </select>
                </label>
                <label>
                  Your name
                  <input
                    type="text"
                    name="name"
                    autoComplete="name"
                    required
                    placeholder="Full name"
                  />
                </label>
                <label>
                  Email (for confirmation)
                  <input
                    type="email"
                    name="contact"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                  />
                </label>
                <label>
                  Message <span className="optional">(optional)</span>
                  <textarea name="message" rows={3} placeholder="Arrival time, special requests…" />
                </label>
                {nightsSummary ? (
                  <p className="nights-summary">{nightsSummary}</p>
                ) : null}
                {datesUnavailable ? (
                  <p className="form-error">Those dates overlap an existing reservation.</p>
                ) : null}
                {formError ? <p className="form-error">{formError}</p> : null}
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={submitting || datesUnavailable}
                >
                  {submitting ? "Submitting…" : "Request booking"}
                </button>
                <p className="form-note">
                  Availability is checked instantly. Hosts are notified by email. No payment on this
                  page.
                </p>
              </form>
            </div>
          </aside>
        </div>
      </main>

      <footer className="site-footer">
        <p>
          Questions? <a href={footerContact.href}>{footerContact.label}</a>
        </p>
      </footer>

      <dialog ref={dialogRef} className="dialog">
        <p>Your reservation request was saved. Keep this reference for your records.</p>
        <textarea readOnly rows={8} value={successBody} onChange={() => undefined} />
        <button type="button" className="btn-primary" onClick={() => dialogRef.current?.close()}>
          Done
        </button>
      </dialog>
    </div>
  );
}