"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  adminLogin,
  clearAdminToken,
  fetchAdminEmailStatus,
  fetchAdminReservations,
  getAdminToken,
  updateReservationStatus,
  type BookingEmailConfigStatus,
  type Reservation,
} from "../../bookings-api";

function statusClass(status: string) {
  if (status === "confirmed") return "confirmed";
  if (status === "cancelled") return "cancelled";
  return "pending";
}

export default function BookingsAdminPage() {
  const [tokenReady, setTokenReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<Reservation[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<BookingEmailConfigStatus | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [rows, email] = await Promise.all([
        fetchAdminReservations(),
        fetchAdminEmailStatus(),
      ]);
      setItems(rows);
      setEmailStatus(email);
      setAuthenticated(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : "LOAD_FAILED";
      if (message === "NOT_AUTHENTICATED" || message === "SESSION_EXPIRED") {
        clearAdminToken();
        setAuthenticated(false);
      } else {
        setLoadError("Could not load reservations.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setTokenReady(true);
    if (getAdminToken()) void load();
  }, [load]);

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError(null);
    try {
      await adminLogin(password);
      setPassword("");
      await load();
    } catch {
      setLoginError("Invalid password or admin not configured on the server.");
    }
  }

  function logout() {
    clearAdminToken();
    setAuthenticated(false);
    setItems([]);
  }

  async function setStatus(id: string, status: "pending" | "confirmed" | "cancelled") {
    try {
      await updateReservationStatus(id, status);
      await load();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message === "DATES_NOT_AVAILABLE") {
        alert("Cannot confirm — dates overlap another active reservation.");
      } else {
        alert("Update failed.");
      }
    }
  }

  if (!tokenReady) return null;

  if (!authenticated) {
    return (
      <div className="admin-shell">
        <form className="admin-login booking-form" onSubmit={onLogin}>
          <h1 style={{ fontFamily: "var(--display)", marginTop: 0 }}>Reservations</h1>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>
            Staff back office — sign in to view guests and manage stays.
          </p>
          <label>
            Admin password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
          {loginError ? <p className="form-error">{loginError}</p> : null}
          <button type="submit" className="btn-primary" disabled={loading}>
            Sign in
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <div className="admin-head">
        <div>
          <p className="eyebrow">Back office</p>
          <h1 style={{ fontFamily: "var(--display)", margin: 0 }}>Reservations</h1>
        </div>
        <div className="admin-actions">
          <button type="button" onClick={() => void load()} disabled={loading}>
            Refresh
          </button>
          <button type="button" onClick={logout}>
            Log out
          </button>
          <a className="nav-cta" href="/" style={{ padding: "0.5rem 1rem" }}>
            Public listing
          </a>
        </div>
      </div>

      {loadError ? <p className="form-error">{loadError}</p> : null}

      {emailStatus && !emailStatus.ready ? (
        <p className="form-error" style={{ maxWidth: "52rem" }}>
          Email alerts are not ready on the API server:{" "}
          {!emailStatus.resendApiKeySet ? "RESEND_API_KEY missing. " : null}
          {!emailStatus.resendFrom ? "RESEND_FROM missing. " : null}
          {emailStatus.hostRecipients === 0 ? "BOOKING_NOTIFY_EMAILS empty. " : null}
          Set these on the <strong>backend</strong> service in Coolify (not the web app), verify your domain
          in Resend, then redeploy the backend.
        </p>
      ) : null}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Guest</th>
              <th>Contact</th>
              <th>Stay</th>
              <th>Guests</th>
              <th>Status</th>
              <th>Requested</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={7}>No reservations yet.</td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.guestName}</strong>
                    {row.message ? (
                      <p style={{ margin: "0.35rem 0 0", color: "var(--muted)", fontSize: "0.82rem" }}>
                        {row.message}
                      </p>
                    ) : null}
                  </td>
                  <td>{row.guestContact}</td>
                  <td>
                    {row.checkIn}
                    {row.checkInTime ? ` from ${row.checkInTime}` : ""}
                    <br />
                    → {row.checkOut}
                    {row.checkOutTime ? ` by ${row.checkOutTime}` : ""}
                  </td>
                  <td>{row.guests}</td>
                  <td>
                    <span className={`status-badge ${statusClass(row.status)}`}>{row.status}</span>
                  </td>
                  <td>{new Date(row.createdAt).toLocaleString()}</td>
                  <td>
                    <div className="admin-actions">
                      {row.status !== "confirmed" ? (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => void setStatus(row.id, "confirmed")}
                        >
                          Confirm
                        </button>
                      ) : null}
                      {row.status !== "pending" ? (
                        <button type="button" onClick={() => void setStatus(row.id, "pending")}>
                          Pending
                        </button>
                      ) : null}
                      {row.status !== "cancelled" ? (
                        <button type="button" onClick={() => void setStatus(row.id, "cancelled")}>
                          Cancel
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}