import { NextRequest } from "next/server";
import { getDb } from "@/lib/firebase-admin";
import { getCorsHeaders, handleCorsOptions } from "@/lib/cors";

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request) ?? new Response(null, { status: 200 });
}

export async function GET(request: NextRequest) {
  const corsHeaders = getCorsHeaders(request);

  try {
    const db = getDb();
    const doc = await db.collection("config").doc("business-hours").get();

    if (!doc.exists) {
      return Response.json(
        { isOpen: true, message: null, schedule: null, timezone: null, enabled: false },
        { headers: corsHeaders }
      );
    }

    const data = doc.data()!;
    if (!data.enabled) {
      return Response.json(
        { isOpen: true, message: null, schedule: data.schedule, timezone: data.timezone, enabled: false },
        { headers: corsHeaders }
      );
    }

    const now = new Date();
    const timezone = data.timezone || "America/Los_Angeles";
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

    const parts = formatter.formatToParts(now);
    const weekday = parts.find((p) => p.type === "weekday")?.value?.toLowerCase() || "";
    const hour = parts.find((p) => p.type === "hour")?.value || "00";
    const minute = parts.find((p) => p.type === "minute")?.value || "00";
    const currentTime = `${hour}:${minute}`;

    const daySchedule = data.schedule?.[weekday];
    let isOpen = false;

    if (daySchedule?.enabled && daySchedule.open && daySchedule.close) {
      isOpen = currentTime >= daySchedule.open && currentTime < daySchedule.close;
    }

    return Response.json(
      {
        isOpen,
        message: isOpen ? null : data.afterHoursMessage || null,
        schedule: data.schedule,
        timezone,
        enabled: true,
      },
      { headers: corsHeaders }
    );
  } catch (err) {
    console.error("Business hours error:", err);
    return Response.json(
      { isOpen: true, message: null, schedule: null, timezone: null, enabled: false },
      { headers: corsHeaders, status: 500 }
    );
  }
}
