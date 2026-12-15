import { mockDashboard } from "@/data/mock-dashboard";
import type { DashboardResponse } from "@/lib/types";

export async function getDashboard(): Promise<DashboardResponse> {
  try {
    const response = await fetch("/api/dashboard", {
      cache: "no-store",
    });

    if (!response.ok) {
      return mockDashboard;
    }

    const data = (await response.json()) as DashboardResponse;

    if (
      !data.success ||
      !Array.isArray(data.games) ||
      data.games.length === 0
    ) {
      return mockDashboard;
    }

    return data;
  } catch {
    return mockDashboard;
  }
}