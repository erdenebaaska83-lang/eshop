import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from "@react-email/components";
import { STORE_NAME } from "@/lib/config";

// Internal alert for the store admin (payment failures, low balance, late payments needing a refund).
// Never put secrets or full signatures in `message`: callers pass the same text that goes to payment_events.

/** Subject, text and template for an admin alert: `sendEmail({ to, ...adminAlertEmailFor(kind, message), idempotencyKey })`. */
export function adminAlertEmailFor(kind: string, message: string) {
  return {
    subject: `[${STORE_NAME}] Анхааруулга: ${kind}`,
    text: message,
    react: <AdminAlertEmail kind={kind} message={message} adminUrl={`${process.env.NEXT_PUBLIC_APP_URL ?? ""}/admin`} />,
  };
}

export function AdminAlertEmail({ kind, message, adminUrl }: { kind: string; message: string; adminUrl: string }) {
  return (
    <Html lang="mn">
      <Head />
      <Preview>{`Анхааруулга: ${kind}`}</Preview>
      <Body style={{ margin: 0, backgroundColor: "#faf6f1", fontFamily: "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif", color: "#271d17" }}>
        <Container style={{ maxWidth: 560, margin: "0 auto", padding: "32px 24px" }}>
          <Text style={{ fontSize: 13, color: "#6e6058", margin: "0 0 16px" }}>{STORE_NAME} · Админы анхааруулга</Text>
          <Section style={{ backgroundColor: "#fefcf9", border: "1px solid #e5dcd3", borderLeft: "4px solid #b4442c", borderRadius: 12, padding: "24px" }}>
            <Heading style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px" }}>{kind}</Heading>
            <Text style={{ fontSize: 15, lineHeight: "24px", margin: "0 0 20px", whiteSpace: "pre-line" }}>{message}</Text>
            <Button href={adminUrl} style={{ backgroundColor: "#31231b", color: "#fefcf9", borderRadius: 999, padding: "10px 20px", fontSize: 14 }}>
              Хянах самбар нээх
            </Button>
          </Section>
          <Text style={{ fontSize: 12, color: "#6e6058", margin: "16px 0 0" }}>Ижил төрлийн анхааруулга цагт нэгээс олон удаа илгээгдэхгүй. Бүгд хянах самбарын «Анхаарах» хэсэгт харагдана.</Text>
        </Container>
      </Body>
    </Html>
  );
}
