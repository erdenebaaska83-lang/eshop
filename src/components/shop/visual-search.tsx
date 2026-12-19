"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImageUpIcon, RefreshCwIcon, ScanSearchIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Product } from "@/lib/catalog";
import { ProductCard } from "./product-card";
import { useStore } from "./store";

type Analysis = { attributes: string[]; matches: [slug: string, score: number][] };

// Example only (labelled "жишээ" in the UI): canned analyses, no image leaves the browser and no AI runs.
// ponytail: a real version would send the photo to a vision model + pgvector similarity search.
const EXAMPLES: { src: string; label: string; analysis: Analysis }[] = [
  {
    src: "/placeholder/cat-lighting.svg",
    label: "Унших булан",
    analysis: {
      attributes: ["Ширээний гэрэл", "Маалинган бүрхүүл", "Дулаан гэрэл", "Чулуу ба керамик", "Цайвар өнгө"],
      matches: [["pleated-linen-table-lamp", 96], ["travertine-dome-lamp", 91], ["dune-stoneware-vase", 78], ["terra-vase-trio", 72]],
    },
  },
  {
    src: "/placeholder/cat-knitwear.svg",
    label: "Өвлийн сүлжмэл",
    analysis: {
      attributes: ["Сүлжмэл", "Бүдүүн хээ", "Шаргал, бор өнгө", "Ноос", "Сул загвар"],
      matches: [["cable-knit-cardigan", 94], ["merino-crew-sweater", 92], ["cashmere-rib-beanie", 85], ["waffle-wool-throw", 74]],
    },
  },
  {
    src: "/placeholder/cat-ceramics.svg",
    label: "Тавиурын чимэглэл",
    analysis: {
      attributes: ["Шавар эдлэл", "Царцсан паалан", "Байгалийн хэлбэр", "Шороон өнгө", "Гар урлал"],
      matches: [["terra-vase-trio", 95], ["dune-stoneware-vase", 93], ["speckled-mug-set", 84], ["pleated-linen-table-lamp", 69]],
    },
  },
];
const UPLOAD_ANALYSIS: Analysis = {
  attributes: ["Дулаан саарал өнгө", "Байгалийн материал", "Зөөлөн гэрэл", "Энгийн чимэглэл"],
  matches: [["cove-boucle-lounge-chair", 88], ["waffle-wool-throw", 86], ["pleated-linen-table-lamp", 83], ["arc-walnut-side-table", 80]],
};

export function VisualSearch() {
  const { catalog } = useStore();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [image, setImage] = useState<string>();
  const [analysis, setAnalysis] = useState<Analysis>();
  const [dragging, setDragging] = useState(false);

  const start = (src: string, result: Analysis) => {
    setImage(src);
    setAnalysis(undefined);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAnalysis(result), 1800);
  };
  const fromFile = (file?: File) => file?.type.startsWith("image/") && start(URL.createObjectURL(file), UPLOAD_ANALYSIS);

  if (!image) {
    return (
      <div className="space-y-10">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            fromFile(e.dataTransfer.files[0]);
          }}
          data-dragging={dragging || undefined}
          className="flex cursor-pointer flex-col items-center rounded-3xl border-2 border-dashed bg-card px-6 py-16 text-center transition-colors hover:border-foreground/30 data-dragging:border-caramel data-dragging:bg-secondary sm:py-24"
        >
          <span className="grid size-16 place-items-center rounded-full bg-secondary">
            <ImageUpIcon className="size-6" />
          </span>
          <span className="mt-5 font-heading text-2xl">Зургаа энд чирж оруулна уу</span>
          <span className="mt-2 max-w-sm text-sm text-muted-foreground">
            Таалагдсан өрөө, кафед харсан эд зүйл, дэлгэцийн зураг. Цуглуулгаас хамгийн ойрыг нь санал болгоно.
          </span>
          <span className="mt-6 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground">Зураг сонгох</span>
          <span className="mt-3 text-xs text-muted-foreground">Зураг таны хөтчөөс гарахгүй.</span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => fromFile(e.target.files?.[0])} />
        </label>

        <div>
          <p className="text-sm text-muted-foreground">Эсвэл жишээнээс сонгоно уу</p>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:gap-5">
            {EXAMPLES.map((ex) => (
              <button key={ex.src} type="button" onClick={() => start(ex.src, ex.analysis)} className="group text-left">
                <span className="relative block aspect-4/3 overflow-hidden rounded-xl bg-muted">
                  <Image src={ex.src} alt="" fill sizes="(min-width: 640px) 30vw, 33vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
                </span>
                <span className="mt-2 block text-sm">{ex.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const matches = analysis?.matches.flatMap(([slug, score]) => {
    const product = catalog.getProduct(slug);
    return product ? [{ product, score }] : [];
  }) as { product: Product; score: number }[] | undefined;

  return (
    <div className="grid gap-10 lg:grid-cols-[22rem_1fr] lg:gap-14">
      <div className="space-y-5 lg:sticky lg:top-28 lg:self-start">
        <div className="relative aspect-4/3 overflow-hidden rounded-2xl bg-muted lg:aspect-4/5">
          {/* eslint-disable-next-line @next/next/no-img-element -- blob: URLs from the user's file */}
          <img src={image} alt="Таны зураг" className="size-full object-cover" />
          {!analysis && (
            <div className="absolute inset-0 bg-foreground/20">
              <div className="absolute inset-x-0 h-1/3 animate-[scan_1.8s_ease-in-out_infinite] bg-linear-to-b from-transparent via-background/50 to-transparent" />
            </div>
          )}
        </div>
        <div aria-live="polite">
          {analysis ? (
            <>
              <p className="text-xs tracking-wider text-muted-foreground uppercase">Зурагнаас олсон шинж</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {analysis.attributes.map((a) => (
                  <span key={a} className="rounded-full bg-secondary px-3 py-1.5 text-xs">
                    {a}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm">
              <ScanSearchIcon className="size-4 animate-pulse text-caramel" /> Өнгө, материал, хэлбэрийг шинжилж байна…
            </p>
          )}
        </div>
        <Button
          variant="outline"
          className="h-10 rounded-full px-4"
          onClick={() => {
            clearTimeout(timer.current);
            setImage(undefined);
          }}
        >
          <RefreshCwIcon /> Өөр зураг оруулах
        </Button>
      </div>

      <div>
        <h2 className="font-heading text-3xl">{matches ? `${matches.length} төстэй бараа` : "Төстэй бараа хайж байна…"}</h2>
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 xl:grid-cols-3">
          {matches
            ? matches.map(({ product, score }) => (
                <div key={product.slug} className="space-y-2">
                  <p className="text-xs font-medium text-caramel">{score}% төстэй (жишээ)</p>
                  <ProductCard product={product} />
                </div>
              ))
            : Array.from({ length: 3 }, (_, i) => <div key={i} className="aspect-4/5 animate-pulse rounded-xl bg-muted" />)}
        </div>
      </div>
    </div>
  );
}
