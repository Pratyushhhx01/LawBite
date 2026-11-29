import { NextResponse } from "next/server";

/**
 * Tells the sign-in page which login methods this server supports.
 * Only booleans are exposed — no secrets leak through this endpoint.
 */
export async function GET() {
  return NextResponse.json({
    google: Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
    ),
    github: Boolean(
      process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET,
    ),
    emailPassword: true,
  });
}
