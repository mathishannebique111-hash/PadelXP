/** @jest-environment node */
jest.mock("@/lib/supabase/server", () => ({ createClient: jest.fn() }));
jest.mock("@/lib/notifications/send-push", () => ({ sendPushNotification: jest.fn() }));
import { isPremium, readAppleReply } from "@/lib/player/server/premium";

const now = new Date("2026-12-24T12:00:00Z");
const ms = (iso: string) => String(Date.parse(iso));
const item = (expires: string, over = {}) => ({ product_id: "premium_monthly", original_transaction_id: "1000", expires_date_ms: ms(expires), ...over });

describe("reçu Apple", () => {
  test("abonnement en cours : la date la plus lointaine compte", () => {
    const reply = { status: 0, latest_receipt_info: [item("2026-12-10T00:00:00Z"), item("2027-01-10T00:00:00Z")] };
    expect(readAppleReply(reply, now)).toEqual({ state: "active", originalId: "1000", expiresAt: new Date("2027-01-10T00:00:00Z") });
  });
  test("abonnement terminé, reçu sans achat, achat remboursé", () => {
    expect(readAppleReply({ status: 0, latest_receipt_info: [item("2026-12-10T00:00:00Z")] }, now).state).toBe("expired");
    expect(readAppleReply({ status: 0, receipt: { in_app: [] } }, now).state).toBe("unknown");
    expect(readAppleReply({ status: 0, latest_receipt_info: [item("2027-01-10T00:00:00Z", { cancellation_date_ms: ms("2026-12-20T00:00:00Z") })] }, now).state).toBe("unknown");
    expect(readAppleReply({ status: 0, latest_receipt_info: [item("2027-01-10T00:00:00Z", { product_id: "autre" })] }, now).state).toBe("unknown");
  });
  test("codes d'Apple : panne, mauvaise clé, reçu refusé", () => {
    for (const status of [21005, 21009, 21100, 21199]) expect(readAppleReply({ status }, now).state).toBe("unknown");
    expect(readAppleReply({ status: 21004 }, now).state).toBe("unconfigured");
    for (const status of [21000, 21002, 21003, 21010]) expect(readAppleReply({ status }, now).state).toBe("refused");
    expect(readAppleReply({ status: 21006, latest_receipt_info: [item("2026-12-01T00:00:00Z")] }, now).state).toBe("expired");
  });
});

describe("accès Premium", () => {
  const row = (is_premium: boolean, premium_until: string | null, payment_method: string | null) => ({ is_premium, premium_until, payment_method });
  test("la date de fin fait foi, sauf carte bancaire et accès offert sans date", () => {
    expect(isPremium(row(true, "2026-12-25T00:00:00Z", "apple"), now)).toBe(true);
    expect(isPremium(row(true, "2026-12-23T00:00:00Z", "apple"), now)).toBe(false);
    expect(isPremium(row(true, "2026-12-23T00:00:00Z", "stripe"), now)).toBe(true);
    expect(isPremium(row(true, null, null), now)).toBe(true);
    expect(isPremium(row(false, "2027-12-25T00:00:00Z", "apple"), now)).toBe(false);
    expect(isPremium(null, now)).toBe(false);
  });
});
