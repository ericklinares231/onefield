import { NextResponse, type NextRequest } from "next/server";
import { claimMyInvitations } from "@/lib/db/invitations";
import { iHaveAPassword } from "@/lib/db/password";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The sign-in link in every OneField email lands here, on whatever device the
// email is opened. It checks the one-time token, signs the person in, accepts
// any firm invitations waiting for their email, then opens the app (or, for someone
// with no password yet, the screen that offers to create one).
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  const failed = new URL("/login?error=link", request.url);

  if (!tokenHash || type !== "email") {
    return NextResponse.redirect(failed);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: tokenHash });
  if (error) {
    return NextResponse.redirect(failed);
  }

  await claimMyInvitations();
  // No password yet: offer to create one ("Not now" goes home; asked again next link).
  // Already signed in: if the check fails, open the app rather than an error page.
  const next = await iHaveAPassword().then(
    (has) => (has ? "/" : "/set-password"),
    () => "/",
  );
  return NextResponse.redirect(new URL(next, request.url));
}
