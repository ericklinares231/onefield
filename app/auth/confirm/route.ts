import { NextResponse, type NextRequest } from "next/server";
import { claimMyInvitations } from "@/lib/db/invitations";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The sign-in link in every OneField email lands here, on whatever device the
// email is opened. It checks the one-time token, signs the person in, accepts
// any firm invitations waiting for their email, then opens the app.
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
  return NextResponse.redirect(new URL("/", request.url));
}
