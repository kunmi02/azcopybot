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
  const [showPassword, setShowPassword] = useState(false);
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
            <span className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M3.27 3.27 20.73 20.73M10.58 10.58a2 2 0 0 0 2.83 2.83M9.88 9.88A3 3 0 0 1 12 9c1.66 0 3 1.34 3 3 0 .4-.08.78-.22 1.12M6.1 6.1C4.22 7.39 2.77 9.4 2 12c1.73 4.39 6 7.5 10 7.5 1.55 0 3.03-.37 4.36-1.03M14.12 14.12A3 3 0 0 1 12 15c-1.66 0-3-1.34-3-3 0-.54.14-1.04.39-1.48"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M12 5c4 0 7.73 2.11 9.56 5.5a10.7 10.7 0 0 1-2.01 2.72"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                    <path
                      d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
                      stroke="currentColor"
                      strokeWidth="1.75"
                    />
                    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.75" />
                  </svg>
                )}
              </button>
            </span>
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