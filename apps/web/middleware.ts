import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const host = request.headers.get("host")?.split(":")[0] ?? "";
  const { pathname } = request.nextUrl;

  const isCopybotHost = host === "copybot" || host.startsWith("copybot.");

  if (isCopybotHost && pathname === "/") {
    return NextResponse.redirect(new URL("/copybot", request.url));
  }

  if (!isCopybotHost && pathname === "/") {
    return NextResponse.rewrite(new URL("/bookings", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|listing/).*)"],
};