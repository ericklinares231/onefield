import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// The sign-in link in the email lands here. It swaps the one-time code for a
// session cookie, then opens the app.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const home = new URL("/", request.url);
  const failed = new URL("/login?error=link", request.url);

  if (!code) {
    return NextResponse.redirect(failed);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return NextResponse.redirect(error ? failed : home);
}
