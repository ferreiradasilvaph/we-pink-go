import { NextResponse, type NextRequest } from "next/server";
import { canonicalRedirect } from "@/lib/canonical";

/** Força o host canônico (ver src/lib/canonical.ts). Sem CANONICAL_HOST, não faz nada. */
export function proxy(req: NextRequest) {
  const target = canonicalRedirect(
    {
      host: req.headers.get("host") ?? "",
      forwardedHost: req.headers.get("x-forwarded-host"),
      pathname: req.nextUrl.pathname,
      search: req.nextUrl.search,
    },
    process.env.CANONICAL_HOST,
  );
  if (target) return NextResponse.redirect(target, 308);
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
