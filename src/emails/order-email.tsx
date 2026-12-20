import { Body, Button, Column, Container, Head, Heading, Hr, Html, Preview, Row, Section, Text } from "@react-email/components";
import type { Address } from "@/db/schema";
import { SHIPPING, STORE_NAME, SUPPORT_EMAIL, type ShippingMethod } from "@/lib/config";
import { formatPrice, orderNumber } from "@/lib/utils";

// Customer order emails. One layout; `kind` swaps the copy and the extra block. Each email also has a plain-text
// version (sent alongside) for clients that don't render HTML. Brand colours as hex: email clients don't do oklch.

export type OrderEmailKind = "confirmation" | "shipped" | "delivered" | "refunded" | "needs_refund";

/** The order fields the emails use: a DB order row with its items fits. */
export type EmailOrder = {
  id: number;
  email: string;
  items: { name: string; options: string | null; qty: number; unitPriceMnt: number }[];
  subtotalMnt: number;
  shippingMnt: number;
  shippingMethod: ShippingMethod;
  totalMnt: number;
  refundedMnt: number;
  shippingAddress: Address | null;
};
export type EmailExtra = { driver?: string; driverPhone?: string; refundMnt?: number; bankReference?: string };

const COPY: Record<OrderEmailKind, { subject: string; heading: string; intro: string }> = {
  confirmation: {
    subject: "захиалга баталгаажлаа",
    heading: "Захиалга өгсөнд баярлалаа",
    intro: "Таны төлбөр амжилттай төлөгдлөө. Бид захиалгыг тань бэлтгэж эхэллээ. И-баримт автоматаар олгогдох бөгөөд хүргэлтэд гарахад дахин мэдэгдэнэ.",
  },
  shipped: {
    subject: "хүргэлтэд гарлаа",
    heading: "Захиалга тань замдаа гарлаа",
    intro: "Таны захиалга хүргэлтэд гарлаа. Хүргэхийн өмнө жолооч тань руу залгана.",
  },
  delivered: {
    subject: "хүргэгдлээ",
    heading: "Захиалга тань хүргэгдлээ",
    intro: "Таалагдана гэдэгт итгэж байна. Ямар нэг зүйл буруу байвал бидэнд мэдэгдээрэй. Бараандаа сэтгэгдэл үлдээвэл бусад худалдан авагчдад тустай.",
  },
  refunded: {
    subject: "буцаалт шилжүүллээ",
    heading: "Буцаалтыг шилжүүллээ",
    intro: "Таны буцаалтыг дансанд тань шилжүүллээ. Банкнаас хамаарч орлого харагдахад хэдэн цаг шаардагдаж магадгүй.",
  },
  needs_refund: {
    subject: "таны төлбөрийг буцаан олгоно",
    heading: "Төлбөрийг тань буцаан олгоно",
    intro:
      "Таны төлбөр захиалгын хадгалах хугацаа дууссаны дараа орсон бөгөөд энэ хооронд бараа дууссан байна. Төлбөрийг бүтнээр нь буцаан шилжүүлнэ. Мөнгө хүлээн авах дансны дугаар, эзэмшигчийн нэрээ энэ имэйлд хариу бичиж илгээнэ үү. Төвөг удсанд хүлцэл өчье.",
  },
};

const appUrl = (path: string) => `${process.env.NEXT_PUBLIC_APP_URL ?? ""}${path}`;

/** Everything sendEmail needs except the idempotency key: `sendEmail({ ...orderEmail(...), idempotencyKey })`. */
export function orderEmail(kind: OrderEmailKind, order: EmailOrder, extra: EmailExtra = {}) {
  const orderUrl = appUrl(`/account/orders/${order.id}`);
  return {
    to: order.email,
    subject: orderEmailSubject(kind, order),
    text: orderEmailText(kind, order, extra, orderUrl),
    react: <OrderEmail kind={kind} order={order} extra={extra} orderUrl={orderUrl} />,
  };
}

export const orderEmailSubject =(kind: OrderEmailKind, o: Pick<EmailOrder, "id">) => `${orderNumber(o.id)}: ${COPY[kind].subject}`;

const greeting = (o: EmailOrder) => (o.shippingAddress?.name ? `Сайн байна уу, ${o.shippingAddress.name.trim().split(/\s+/)[0]}.` : "Сайн байна уу.");

/** Plain-text twin of <OrderEmail>. */
export function orderEmailText(kind: OrderEmailKind, o: EmailOrder, extra: EmailExtra, orderUrl: string) {
  const lines = o.items.map((i) => `• ${i.name}${i.options ? ` (${i.options})` : ""} × ${i.qty}: ${formatPrice(i.unitPriceMnt * i.qty)}`);
  return [
    greeting(o),
    "",
    COPY[kind].intro,
    ...(kind === "shipped" && extra.driver ? ["", `Жолооч: ${extra.driver}${extra.driverPhone ? `, утас ${extra.driverPhone}` : ""}`] : []),
    ...(kind === "refunded" && extra.refundMnt !== undefined
      ? ["", `Буцаасан дүн: ${formatPrice(extra.refundMnt)}`, ...(extra.bankReference ? [`Банкны гүйлгээний дугаар: ${extra.bankReference}`] : [])]
      : []),
    "",
    `${orderNumber(o.id)}`,
    ...lines,
    `${SHIPPING[o.shippingMethod].label}: ${o.shippingMnt ? formatPrice(o.shippingMnt) : "Үнэгүй"}`,
    `Нийт: ${formatPrice(o.totalMnt)} (НӨАТ орсон)`,
    "",
    `Захиалгаа харах: ${orderUrl}`,
    `Асуух зүйл байвал: ${SUPPORT_EMAIL}`,
  ].join("\n");
}

export function OrderEmail({ kind, order: o, extra = {}, orderUrl }: { kind: OrderEmailKind; order: EmailOrder; extra?: EmailExtra; orderUrl: string }) {
  const copy = COPY[kind];
  const a = o.shippingAddress;
  return (
    <Html lang="mn">
      <Head />
      <Preview>{`${copy.heading} · ${orderNumber(o.id)}`}</Preview>
      <Body style={{ margin: 0, backgroundColor: c.bg, fontFamily: sans, color: c.fg }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "40px 24px" }}>
          <Text style={{ fontFamily: serif, fontSize: 24, margin: "0 0 32px", letterSpacing: "-0.01em" }}>{STORE_NAME}</Text>

          <Section style={{ backgroundColor: c.card, border: `1px solid ${c.border}`, borderRadius: 16, padding: "32px 28px" }}>
            <Heading style={{ fontFamily: serif, fontWeight: 400, fontSize: 28, lineHeight: "34px", margin: "0 0 12px" }}>{copy.heading}</Heading>
            <Text style={{ ...p, margin: "0 0 24px" }}>
              {greeting(o)} {copy.intro}
            </Text>

            {kind === "shipped" && extra.driver && (
              <Section style={box}>
                <Text style={label}>Жолооч</Text>
                <Text style={{ ...p, margin: "4px 0 0" }}>
                  {extra.driver}
                  {extra.driverPhone && ` · ${extra.driverPhone}`}
                </Text>
              </Section>
            )}

            {kind === "refunded" && extra.refundMnt !== undefined && (
              <Section style={box}>
                <Text style={label}>Буцаалт</Text>
                <Text style={{ ...p, margin: "4px 0 0" }}>{formatPrice(extra.refundMnt)}</Text>
                {extra.bankReference && <Text style={{ ...small, margin: "4px 0 0" }}>Банкны гүйлгээний дугаар: {extra.bankReference}</Text>}
                {o.refundedMnt < o.totalMnt && (
                  <Text style={{ ...small, margin: "4px 0 0" }}>
                    Нийт {formatPrice(o.totalMnt)}-өөс {formatPrice(o.refundedMnt)} буцаагдсан
                  </Text>
                )}
              </Section>
            )}

            <Button href={orderUrl} style={{ backgroundColor: c.primary, color: c.card, borderRadius: 999, padding: "12px 24px", fontSize: 14 }}>
              Захиалгаа харах
            </Button>

            <Hr style={{ borderColor: c.border, margin: "32px 0 20px" }} />
            <Text style={label}>Захиалга {orderNumber(o.id)}</Text>
            {o.items.map((it, i) => (
              <Row key={i} style={{ marginTop: 12 }}>
                <Column>
                  <Text style={{ ...p, margin: 0 }}>
                    {it.qty} × {it.name}
                  </Text>
                  {it.options && <Text style={{ ...small, margin: 0 }}>{it.options}</Text>}
                </Column>
                <Column align="right" style={{ verticalAlign: "top" }}>
                  <Text style={{ ...p, margin: 0 }}>{formatPrice(it.unitPriceMnt * it.qty)}</Text>
                </Column>
              </Row>
            ))}

            <Hr style={{ borderColor: c.border, margin: "20px 0 12px" }} />
            {[
              ["Барааны дүн", formatPrice(o.subtotalMnt)],
              [SHIPPING[o.shippingMethod].label, o.shippingMnt ? formatPrice(o.shippingMnt) : "Үнэгүй"],
            ].map(([k, v]) => (
              <Row key={k}>
                <Column>
                  <Text style={{ ...small, margin: "4px 0" }}>{k}</Text>
                </Column>
                <Column align="right">
                  <Text style={{ ...small, margin: "4px 0" }}>{v}</Text>
                </Column>
              </Row>
            ))}
            <Row>
              <Column>
                <Text style={{ ...p, fontWeight: 600, margin: "8px 0 0" }}>Нийт (НӨАТ орсон)</Text>
              </Column>
              <Column align="right">
                <Text style={{ ...p, fontWeight: 600, margin: "8px 0 0" }}>{formatPrice(o.totalMnt)}</Text>
              </Column>
            </Row>

            {kind === "confirmation" && a && (
              <>
                <Hr style={{ borderColor: c.border, margin: "20px 0" }} />
                <Text style={label}>Хүргэх хаяг</Text>
                <Text style={{ ...p, margin: "4px 0 0" }}>
                  {a.name}
                  <br />
                  {a.city}, {a.district} дүүрэг, {a.khoroo}
                  <br />
                  {a.line1}
                </Text>
              </>
            )}
          </Section>

          <Text style={{ ...small, textAlign: "center", margin: "24px 0 0" }}>
            {STORE_NAME} · Асуух зүйл байвал {SUPPORT_EMAIL} хаягаар холбогдоорой.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

const c = { bg: "#faf6f1", card: "#fefcf9", fg: "#271d17", primary: "#31231b", muted: "#f2ece4", mutedFg: "#6e6058", border: "#e5dcd3" };
// Literata is the site's heading face; email clients that lack it fall back to Georgia.
const serif = "Literata, Georgia, 'Times New Roman', serif";
const sans = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";
const p = { fontSize: 15, lineHeight: "24px" };
const small = { fontSize: 13, lineHeight: "20px", color: c.mutedFg };
const label = { ...small, margin: 0, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase" as const };
const box = { backgroundColor: c.muted, borderRadius: 12, padding: "16px 20px", marginBottom: 24 };
