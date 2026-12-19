"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useVisitorData } from "@fingerprint/react";
import { ArrowUpIcon, PackageIcon, SparklesIcon, XIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { orderStatusLabel, type ChatOrder, type Product } from "@/lib/catalog";
import { GIFT_THRESHOLD_MNT } from "@/lib/config";
import { cn, formatPrice } from "@/lib/utils";
import { LogoMark } from "./logo";
import { useStore } from "./store";

type Msg = { id: number; role: "user" | "assistant"; text: string; products?: Product[]; order?: ChatOrder };
type ChatEvent = { type: "text"; delta: string } | { type: "products"; slugs: string[] } | { type: "order"; order?: ChatOrder };

const SUGGESTIONS = [`${formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош бэлэг`, "Унших буланд гэрэл", "Аль сүлжмэл нь дулаан бэ?", "Миний захиалга хаана явна?"];
const fingerprintReady = !!process.env.NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY;

/** Rendered only inside <FingerprintProvider> (see the shop layout); without a key it shows a notice instead. */
export function StylistChat() {
  const { chatOpen, setChatOpen, compare } = useStore();
  return (
    <>
      <button
        type="button"
        onClick={() => setChatOpen(true)}
        aria-label="AI стилистээс асуух"
        className={cn(
          "fixed right-4 z-40 flex h-12 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground shadow-lg shadow-foreground/15 transition-all hover:-translate-y-0.5 sm:right-6 sm:px-5",
          compare.length ? "bottom-22 sm:bottom-6" : "bottom-4 sm:bottom-6",
          chatOpen && "pointer-events-none scale-90 opacity-0",
        )}
      >
        <SparklesIcon className="size-4" />
        <span className="hidden sm:inline">Стилистээс асуух</span>
      </button>

      <section
        role="dialog"
        aria-label="AI стилист"
        aria-hidden={!chatOpen}
        inert={!chatOpen}
        className={cn(
          "fixed inset-0 z-50 flex flex-col bg-background transition-all duration-300 sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(40rem,calc(100svh-3rem))] sm:w-[25rem] sm:origin-bottom-right sm:rounded-2xl sm:border sm:shadow-2xl sm:shadow-foreground/15",
          !chatOpen && "pointer-events-none translate-y-4 opacity-0 sm:scale-95",
        )}
      >
        <header className="flex items-center gap-3 border-b px-5 py-4">
          <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
            <LogoMark className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-heading text-lg leading-tight">Maison стилист</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-emerald-600" /> AI туслах · бүх цуглуулгыг мэднэ
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Стилистийг хаах" onClick={() => setChatOpen(false)}>
            <XIcon />
          </Button>
        </header>
        {fingerprintReady ? (
          <Conversation />
        ) : (
          <p className="m-5 rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">Стилист одоогоор тохируулагдаагүй байна.</p>
        )}
      </section>
    </>
  );
}

function Conversation() {
  const { chatOpen, setChatOpen, catalog } = useStore();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [credits, setCredits] = useState<number | null>(null);
  const { getData } = useVisitorData({ immediate: false });
  const listRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs]);

  useEffect(() => {
    if (!chatOpen || credits !== null) return;
    getData()
      .then(({ event_id }) => fetch(`/api/chat?eventId=${encodeURIComponent(event_id)}`))
      .then((r) => r.json())
      .then((d) => d.credits !== undefined && setCredits(d.credits))
      .catch(console.error); // send() shows the shopper what went wrong
  }, [chatOpen, credits, getData]);

  async function send(text: string) {
    text = text.trim();
    if (!text || busy || credits === 0) return;
    setInput("");
    setBusy(true);
    const id = (nextId.current += 2);
    const history = [...msgs, { role: "user", text }].filter((m) => m.text).map((m) => ({ role: m.role, content: m.text }));
    const patch = (fn: (m: Msg) => Partial<Msg>) => setMsgs((ms) => ms.map((x) => (x.id === id + 1 ? { ...x, ...fn(x) } : x)));
    setMsgs((m) => [...m, { id, role: "user", text }, { id: id + 1, role: "assistant", text: "" }]);

    try {
      // Only the event ID goes to the server; it looks up the visitor ID itself, so the client can't fake one.
      const visit = await getData().catch(() => null);
      if (!visit) return patch(() => ({ text: "Таны хөтчийг баталгаажуулж чадсангүй. Зар хаагч (ad blocker) ашигладаг бол энэ сайтыг зөвшөөрөөд дахин оролдоно уу." }));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: visit.event_id, messages: history }),
      });
      const left = res.headers.get("x-credits-left");
      if (left) setCredits(Number(left));
      if (!res.ok || !res.body) {
        const { error } = await res.json().catch(() => ({}));
        if (error) patch(() => ({ text: error }));
        return;
      }
      // NDJSON: one event per line; a read can end mid-line, so keep the tail for the next chunk.
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (let r = await reader.read(); !r.done; r = await reader.read()) {
        const lines = (buf + r.value).split("\n");
        buf = lines.pop()!;
        for (const line of lines) {
          const e: ChatEvent = JSON.parse(line);
          if (e.type === "text") patch((m) => ({ text: m.text + e.delta }));
          else if (e.type === "products") patch(() => ({ products: e.slugs.map(catalog.getProduct).filter((p): p is Product => !!p) }));
          else if (e.type === "order") patch(() => ({ order: e.order }));
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      patch((m) => (m.text || m.products || m.order ? {} : { text: "Уучлаарай, хариулж чадсангүй. Дахин оролдоно уу." }));
      setBusy(false);
    }
  }

  return (
    <>
      <div ref={listRef} className="flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite">
        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-secondary px-4 py-3 text-sm">
          Сайн байна уу! Би бараа олох, харьцуулах, хэмжээ зөвлөх, захиалгаа шалгахад тусална. Юу хайж байна вэ?
        </div>
        {msgs.length === 0 && credits !== 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="rounded-full border bg-card px-3 py-1.5 text-xs transition-colors hover:bg-muted">
                {s}
              </button>
            ))}
          </div>
        )}

        {msgs.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm text-primary-foreground">
              {m.text}
            </div>
          ) : (
            <div key={m.id} className="space-y-3">
              {m.text ? (
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-secondary px-4 py-3 text-sm whitespace-pre-line">{m.text}</div>
              ) : (
                <div className="flex w-fit gap-1 rounded-2xl rounded-tl-sm bg-secondary px-4 py-3.5" aria-label="Стилист бичиж байна">
                  {[0, 150, 300].map((d) => (
                    <span key={d} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${d}ms` }} />
                  ))}
                </div>
              )}
              {m.products && (
                <ul className="space-y-2">
                  {m.products.map((p) => (
                    <ChatProduct key={p.slug} product={p} onNavigate={() => setChatOpen(false)} />
                  ))}
                </ul>
              )}
              {m.order && (
                <Link
                  href={`/account/orders/${m.order.id}`}
                  onClick={() => setChatOpen(false)}
                  className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm transition-colors hover:bg-muted"
                >
                  <span className="grid size-10 place-items-center rounded-full bg-secondary">
                    <PackageIcon className="size-4" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-medium">{m.order.number}</span>
                    <span className="block text-xs text-muted-foreground">
                      {orderStatusLabel[m.order.status]}
                      {m.order.driver && ` · жолооч ${m.order.driver.name}`}
                    </span>
                  </span>
                  <span className="text-xs underline underline-offset-4">Дэлгэрэнгүй</span>
                </Link>
              )}
            </div>
          ),
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="border-t p-4"
      >
        <div className="flex items-center gap-2 rounded-full border bg-card py-1 pr-1 pl-4 focus-within:ring-3 focus-within:ring-ring/30">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={credits === 0 ? "Өнөөдрийн үнэгүй мессеж дууссан" : "Хайж буй зүйлээ бичнэ үү…"}
            disabled={credits === 0}
            maxLength={2000}
            aria-label="Стилист рүү мессеж бичих"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <Button type="submit" size="icon" className="rounded-full" disabled={busy || !input.trim() || credits === 0} aria-label="Илгээх">
            <ArrowUpIcon />
          </Button>
        </div>
        <p className="mt-2 text-center text-[0.7rem] text-muted-foreground">
          {credits !== null && `${credits} үнэгүй мессеж үлдсэн · `}AI алдаа гаргаж болно.
        </p>
      </form>
    </>
  );
}

function ChatProduct({ product, onNavigate }: { product: Product; onNavigate: () => void }) {
  const { addToCart } = useStore();
  const needsOptions = !!product.sizes?.length || (product.colors?.length ?? 0) > 1;
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-2 pr-3">
      <Image src={product.image} alt="" width={56} height={70} className="h-17.5 w-14 rounded-lg bg-muted object-cover" />
      <div className="min-w-0 flex-1">
        <Link href={`/products/${product.slug}`} onClick={onNavigate} className="block truncate text-sm font-medium hover:underline">
          {product.name}
        </Link>
        <p className="text-xs text-muted-foreground">
          {formatPrice(product.priceMnt)} · ★ {product.rating}
        </p>
      </div>
      {needsOptions ? (
        <Link href={`/products/${product.slug}`} onClick={onNavigate} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "rounded-full")}>
          Сонгох
        </Link>
      ) : (
        <Button size="sm" className="rounded-full" disabled={product.stock === 0} onClick={() => addToCart({ slug: product.slug, qty: 1 }, false)}>
          Сагслах
        </Button>
      )}
    </li>
  );
}

export function AskStylistButton({ className }: { className?: string }) {
  const { setChatOpen } = useStore();
  return (
    <Button size="lg" className={cn("h-11 rounded-full px-5", className)} onClick={() => setChatOpen(true)}>
      <SparklesIcon /> Стилистээс асуух
    </Button>
  );
}
