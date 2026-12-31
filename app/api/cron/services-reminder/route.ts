import crypto from "node:crypto"
import { NextResponse } from "next/server"
import { sendAllDueServiceReminders } from "@/app/service/service.service"

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) {
    return NextResponse.json(
      { error: "CRON_SECRET no está configurado" },
      { status: 500 },
    )
  }

  const authHeader = request.headers.get("authorization")
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  const providedToken = authHeader.slice("Bearer ".length)
  const expectedBuffer = Buffer.from(cronSecret, "utf8")
  const providedBuffer = Buffer.from(providedToken, "utf8")

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 })
  }

  const summary = await sendAllDueServiceReminders()
  return NextResponse.json(summary, { status: 200 })
}
