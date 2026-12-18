"use client";

import Link from "next/link";
import { SparklesIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { useStore } from "./store";

// Phase 3–4 placeholder: the real AI stylist (streaming chat, Fingerprint quota) replaces this in phase 8.
export function StylistChat() {
  const { chatOpen, setChatOpen } = useStore();
  return (
    <Sheet open={chatOpen} onOpenChange={setChatOpen}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="font-heading text-2xl font-normal">AI стилист</SheetTitle>
          <SheetDescription>Удахгүй нээгдэнэ</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 p-6 text-sm text-muted-foreground">
          <p>Хайж буй зүйлээ өөрийн үгээр бичихэд стилист бүх цуглуулгаас бэлэн байгаа, төсөвт тань багтах барааг санал болгоно.</p>
          <Link href="/products" onClick={() => setChatOpen(false)} className={cn(buttonVariants({ variant: "outline" }), "rounded-full")}>
            Одоохондоо бүх барааг үзэх
          </Link>
        </div>
      </SheetContent>
    </Sheet>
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
