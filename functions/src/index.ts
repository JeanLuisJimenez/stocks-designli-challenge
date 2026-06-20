import { setGlobalOptions } from "firebase-functions";
import { onSchedule } from "firebase-functions/scheduler";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";
import * as https from "https";

setGlobalOptions({ maxInstances: 10 });

admin.initializeApp();

const db = admin.firestore();
const messaging = admin.messaging();

const FINNHUB_API_KEY = defineSecret("FINNHUB_API_KEY");

async function fetchQuote(symbol: string, apiKey: string): Promise<number | null> {
  return new Promise((resolve) => {
    const url = `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${apiKey}`;
    https.get(url, (res) => {
      let raw = "";
      res.on("data", (chunk) => (raw += chunk));
      res.on("end", () => {
        try {
          const data = JSON.parse(raw);
          resolve(data.c ?? null);
        } catch {
          resolve(null);
        }
      });
    }).on("error", () => resolve(null));
  });
}

async function sendPriceNotification(
  token: string,
  symbol: string,
  price: number,
  direction: "above" | "below",
  threshold: number
): Promise<void> {
  await messaging.send({
    token,
    notification: {
      title: `${symbol} price alert`,
      body: `${symbol} is ${direction} $${threshold.toFixed(2)} — now at $${price.toFixed(2)}`,
    },
    data: { symbol, price: String(price) },
  });
}

// Runs every 5 minutes during market hours (Mon-Fri 14:30-21:00 UTC = 9:30-16:00 EST)
export const checkPriceAlerts = onSchedule(
  { schedule: "*/5 14-21 * * 1-5", secrets: [FINNHUB_API_KEY] },
  async () => {
    const alertsSnap = await db.collectionGroup("alerts").where("enabled", "==", true).get();
    if (alertsSnap.empty) return;

    // Group alerts by symbol to minimize API calls
    const bySymbol = new Map<string, { uid: string; high?: number; low?: number }[]>();
    for (const doc of alertsSnap.docs) {
      const data = doc.data() as { symbol: string; high?: number; low?: number; enabled: boolean };
      const uid = doc.ref.parent.parent?.id;
      if (!uid) continue;
      if (!bySymbol.has(data.symbol)) bySymbol.set(data.symbol, []);
      bySymbol.get(data.symbol)!.push({ uid, high: data.high, low: data.low });
    }

    const apiKey = FINNHUB_API_KEY.value();

    for (const [symbol, alerts] of bySymbol) {
      const price = await fetchQuote(symbol, apiKey);
      if (price == null) continue;

      for (const alert of alerts) {
        const hitHigh = alert.high != null && price >= alert.high;
        const hitLow = alert.low != null && price <= alert.low;
        if (!hitHigh && !hitLow) continue;

        const tokenDoc = await db.doc(`users/${alert.uid}/config/fcmToken`).get();
        const token = tokenDoc.data()?.token as string | undefined;
        if (!token) continue;

        const direction = hitHigh ? "above" : "below";
        const threshold = (hitHigh ? alert.high : alert.low)!;

        await sendPriceNotification(token, symbol, price, direction, threshold).catch((e) =>
          console.error(`FCM error for ${alert.uid}:`, e)
        );
      }
    }
  }
);