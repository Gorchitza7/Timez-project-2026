import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_SESSION_COOKIE } from "@/lib/constants";

export function proxy(request: NextRequest) {
  const response =
    request.nextUrl.pathname !== "/manage-store" &&
    !request.cookies.has(ADMIN_SESSION_COOKIE)
      ? NextResponse.redirect(new URL("/manage-store", request.url), 303)
      : NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: ["/manage-store/:path*"] };
