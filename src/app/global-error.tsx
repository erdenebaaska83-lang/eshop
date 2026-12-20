"use client"; // Error boundaries must be Client Components

// Replaces the root layout when it fails, so it brings its own <html>/<body> and inline styles (no globals.css).
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="mn">
      <body style={{ margin: 0, fontFamily: "-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif", background: "#faf6f1", color: "#271d17" }}>
        <title>Алдаа · Maison</title>
        <main style={{ maxWidth: 480, margin: "0 auto", padding: "96px 16px", textAlign: "center" }}>
          <h1 style={{ fontFamily: "Georgia, serif", fontWeight: 400, fontSize: 36 }}>Ямар нэг зүйл буруу боллоо</h1>
          <p style={{ color: "#6e6058" }}>Түр хүлээгээд дахин оролдоно уу.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ marginTop: 24, background: "#31231b", color: "#fefcf9", border: 0, borderRadius: 999, padding: "12px 24px", fontSize: 15, cursor: "pointer" }}
          >
            Дахин оролдох
          </button>
        </main>
      </body>
    </html>
  );
}
