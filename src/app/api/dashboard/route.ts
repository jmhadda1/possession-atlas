import {
  NextResponse,
} from "next/server";

import {
  getDashboardData,
} from "@/lib/dashboard-server";

export const dynamic =
  "force-dynamic";


export async function GET() {
  try {
    const data =
      await getDashboardData();

    return NextResponse.json(
      data,
      {
        status:
          200,

        headers: {
          "Cache-Control":
            "public, s-maxage=900, stale-while-revalidate=86400",
        },
      }
    );

  } catch (
    error
  ) {
    const message =
      error instanceof Error
        ? error.message
        : "Prediction service is currently unavailable.";

    const notConfigured =
      message.includes(
        "not configured"
      );

    return NextResponse.json(
      {
        success:
          false,

        error:
          message,
      },
      {
        status:
          notConfigured
            ? 503
            : 502,
      }
    );
  }
}