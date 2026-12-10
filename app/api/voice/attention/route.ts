import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const car = searchParams.get("car") || "car";
  const ac = searchParams.get("ac") || "";
  const pickup = searchParams.get("pickup") || "Kolhapur";
  const drop = searchParams.get("drop") || "destination";

  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">
    Attention! You have received a new priority ${ac} ${car} booking from ${pickup} to ${drop} on Kolhapur Travels.
    If you are available, please open your Driver App and accept the booking now.
  </Say>
  <Pause length="1"/>
  <Say voice="Polly.Aditi" language="en-IN">
    Repeating: New ${ac} ${car} booking from ${pickup} to ${drop}. Open your Driver App to accept.
  </Say>
</Response>`;

  return new NextResponse(twiml, {
    headers: { "Content-Type": "text/xml" },
  });
}

export async function GET(req: Request) {
  return POST(req);
}
