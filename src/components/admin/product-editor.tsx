"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { upload } from "@imagekit/next";
import { ArchiveIcon, ChevronLeftIcon, ChevronRightIcon, ImagePlusIcon, Loader2Icon, PlusIcon, SparklesIcon, Trash2Icon, VideoIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { ProductStatusBadge } from "@/components/admin/status-badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { LOW_STOCK, type AdminProduct, type Category, type ProductStatus } from "@/lib/catalog";
import { STORE_NAME } from "@/lib/config";
import { slugify } from "@/lib/slug";
import { cn } from "@/lib/utils";
import { saveProduct, setProductStatus } from "@/server/admin";

const STATUS_ITEMS = [
  { value: "active", label: "Идэвхтэй" },
  { value: "draft", label: "Ноорог" },
  { value: "archived", label: "Архивласан" },
];
const MB = 1024 * 1024;

/** Uploads one file straight from the browser to ImageKit, signed by the admin-only route. Resolves to its URL. */
async function uploadFile(file: File, onProgress?: (percent: number) => void) {
  const res = await fetch("/api/imagekit/auth");
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Байршуулах эрх авч чадсангүй. Дахин нэвтэрч оролдоно уу.");
  const { url } = await upload({
    ...body,
    publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!,
    file,
    fileName: file.name,
    folder: "/maison/products",
    onProgress: onProgress && ((e) => onProgress(Math.round((e.loaded / e.total) * 100))),
  });
  return url!;
}
const errorText = (e: unknown) => (e instanceof Error ? e.message : "Дахин оролдоно уу.");
const toMnt = (v: string) => Math.max(0, Math.round(Number(v))) || 0;

type VariantRow = { id?: number; sku: string; color: string; size: string; price: string; compareAt: string; stock: string; threshold: string };

function Field({ label, id, hint, children }: { label: string; id: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function ProductEditor({ product, categories }: { product?: AdminProduct; categories: Category[] }) {
  const CATEGORY_ITEMS = categories.map((c) => ({ value: c.slug, label: c.name }));
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug;
  const router = useRouter();
  const isNew = !product;
  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [category, setCategory] = useState(product?.category ?? categories[0]?.slug ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "Maison Studio");
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? "draft");
  const [description, setDescription] = useState(product?.description ?? "");
  const [highlights, setHighlights] = useState((product?.highlights ?? []).join("\n"));
  const [tags, setTags] = useState<string[]>(product?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [attributes, setAttributes] = useState<[string, string][]>(product?.specs.length ? product.specs : [["", ""]]);
  const [media, setMedia] = useState<string[]>(product?.images ?? []);
  const [uploading, setUploading] = useState(0); // images in flight
  const [video, setVideo] = useState(product?.video ?? "");
  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  const [variants, setVariants] = useState<VariantRow[]>(
    (product?.variants ?? [{ id: undefined, sku: "", color: undefined, size: undefined, priceMnt: 0, compareAtMnt: undefined, stock: 0, lowStockThreshold: LOW_STOCK }]).map((v) => ({
      id: v.id,
      sku: v.sku,
      color: v.color ?? "",
      size: v.size ?? "",
      price: v.priceMnt ? String(v.priceMnt) : "",
      compareAt: v.compareAtMnt ? String(v.compareAtMnt) : "",
      stock: String(v.stock),
      threshold: String(v.lowStockThreshold),
    })),
  );
  const [metaTitle, setMetaTitle] = useState(product ? (product.seoTitle ?? `${product.name} | ${STORE_NAME}`) : "");
  const [metaDescription, setMetaDescription] = useState(product ? (product.seoDescription ?? product.description.slice(0, 155)) : "");
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);

  // Sample only (labelled): the real AI copywriter isn't connected. Fills the fields with a template to review.
  function generate() {
    if (!name.trim()) return toast.error("Эхлээд барааны нэрийг оруулна уу");
    setGenerating(true);
    setTimeout(() => {
      const cat = categoryName(category).toLowerCase();
      setDescription(
        `${name} бол өдөр тутам хэрэглэхэд зориулсан, ${cat} ангиллын нямбай хийцтэй бүтээгдэхүүн. Байгалийн материалаар бага хэмжээгээр үйлдвэрлэсэн тул хэрэглэх тусам улам дасамжтай болно.`,
      );
      setHighlights(["Байгалийн материал, бага хэмжээний үйлдвэрлэл", "Гар аргаар өнгөлсөн", "Хуванцаргүй савлагаа"].join("\n"));
      setMetaTitle(`${name} | ${STORE_NAME}`);
      setMetaDescription(`${STORE_NAME}-аас ${name} худалдан аваарай: ${cat}, байгалийн материалаар хийсэн. Улаанбаатар дотор хүргэнэ.`);
      setGenerating(false);
      toast.success("Жишээ ноорог бөглөлөө", { description: "Энэ нь жинхэнэ AI биш, загвар бичвэр. Хадгалахаасаа өмнө засна уу." });
    }, 800);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error("Барааны нэрийг оруулна уу");
    setSaving(true);
    const res = await saveProduct({
      id: product?.id,
      name,
      slug,
      category,
      brand,
      status,
      description,
      highlights: highlights
        .split("\n")
        .map((h) => h.trim())
        .filter(Boolean),
      tags,
      specs: attributes.filter(([k, v]) => k.trim() && v.trim()),
      images: media,
      video: video || undefined,
      seoTitle: metaTitle,
      seoDescription: metaDescription,
      variants: variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        color: v.color,
        size: v.size,
        priceMnt: toMnt(v.price),
        compareAtMnt: toMnt(v.compareAt) || undefined,
        stock: Math.trunc(Number(v.stock)) || 0,
        lowStockThreshold: Math.trunc(Number(v.threshold)) || 0,
      })),
    }).catch(() => ({ error: "Барааг хадгалж чадсангүй. Дахин оролдоно уу.", id: undefined }));
    setSaving(false);
    if (res.error) return void toast.error(res.error);
    toast.success(isNew ? "Бараа үүслээ" : "Хадгаллаа", { description: name });
    if (isNew) router.push(`/admin/products/${res.id}`);
  }

  async function addFiles(files: FileList | null) {
    const images = [...(files ?? [])].filter((f) => f.type.startsWith("image/"));
    const tooBig = images.filter((f) => f.size > 10 * MB);
    if (tooBig.length) toast.error("Зураг 10 MB-аас ихгүй байна", { description: tooBig.map((f) => f.name).join(", ") });
    const ok = images.filter((f) => f.size <= 10 * MB);
    if (!ok.length) return;
    setUploading((n) => n + ok.length);
    const results = await Promise.allSettled(ok.map((f) => uploadFile(f).finally(() => setUploading((n) => n - 1))));
    setMedia((m) => [...m, ...results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))]);
    const failed = results.find((r) => r.status === "rejected");
    if (failed) toast.error("Зарим зураг байршсангүй", { description: errorText(failed.reason) });
  }

  async function addVideo(file?: File) {
    if (!file) return;
    if (!file.type.startsWith("video/")) return void toast.error("Видео файл сонгоно уу");
    if (file.size > 100 * MB) return void toast.error("Видео 100 MB-аас ихгүй байна");
    setVideoProgress(0);
    try {
      setVideo(await uploadFile(file, setVideoProgress));
    } catch (e) {
      toast.error("Видео байршсангүй", { description: errorText(e) });
    }
    setVideoProgress(null);
  }

  function moveMedia(i: number, dir: -1 | 1) {
    setMedia((m) => {
      const next = [...m];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      return next;
    });
  }

  function addTag() {
    const t = slugify(tagDraft);
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagDraft("");
  }

  const updateVariant = (i: number, patch: Partial<VariantRow>) => setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const totalStock = variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);

  return (
    <form onSubmit={save} className="pb-24">
      <div className="grid gap-6 p-8 xl:grid-cols-3">
        {/* ---------------- Main column ---------------- */}
        <div className="grid content-start gap-6 xl:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Үндсэн мэдээлэл</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Нэр" id="name">
                  <Input
                    id="name"
                    value={name}
                    placeholder="ж: Маалинган дэрний уут"
                    onChange={(e) => {
                      setName(e.target.value);
                      if (!slugTouched) setSlug(slugify(e.target.value));
                    }}
                  />
                </Field>
                <Field label="Slug (URL)" id="slug" hint={`/products/${slug || "…"}`}>
                  <Input
                    id="slug"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(slugify(e.target.value));
                    }}
                  />
                </Field>
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="description">Тайлбар</Label>
                  <Button type="button" variant="outline" size="xs" onClick={generate} disabled={generating}>
                    {generating ? <Loader2Icon className="animate-spin" /> : <SparklesIcon className="text-caramel" />}
                    {generating ? "Бичиж байна…" : "Жишээ ноорог (AI биш)"}
                  </Button>
                </div>
                <Textarea
                  id="description"
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={generating}
                  placeholder="Юугаараа онцлог вэ? Материал, мэдрэмж, гэрт хэрхэн зохицох."
                  className={cn(generating && "animate-pulse")}
                />
              </div>

              <Field label="Онцлог" id="highlights" hint="Мөр бүрд нэг. Барааны хуудсанд жагсаалтаар харагдана.">
                <Textarea id="highlights" rows={3} value={highlights} onChange={(e) => setHighlights(e.target.value)} disabled={generating} className={cn(generating && "animate-pulse")} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Зураг, видео</CardTitle>
              <CardDescription>Эхний зураг нүүр зураг болно. Сумаар дарааллыг өөрчилнө.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3 lg:grid-cols-4">
                {media.map((src, i) => (
                  <div key={src} className="group relative aspect-4/5 overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
                    <Image src={src} alt="" fill sizes="200px" loading="eager" className="object-cover" />
                    {i === 0 && <span className="absolute top-2 left-2 rounded-full bg-background/90 px-2 py-0.5 text-[11px] font-medium">Нүүр</span>}
                    <div className="absolute inset-x-2 bottom-2 flex justify-between opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                      <div className="flex gap-1">
                        <Button type="button" size="icon-xs" variant="secondary" disabled={i === 0} onClick={() => moveMedia(i, -1)} aria-label="Зүүн тийш">
                          <ChevronLeftIcon />
                        </Button>
                        <Button type="button" size="icon-xs" variant="secondary" disabled={i === media.length - 1} onClick={() => moveMedia(i, 1)} aria-label="Баруун тийш">
                          <ChevronRightIcon />
                        </Button>
                      </div>
                      <Button type="button" size="icon-xs" variant="secondary" onClick={() => setMedia((m) => m.filter((_, j) => j !== i))} aria-label="Зураг хасах">
                        <XIcon />
                      </Button>
                    </div>
                  </div>
                ))}
                {Array.from({ length: uploading }, (_, i) => (
                  <div key={i} className="flex aspect-4/5 items-center justify-center rounded-lg bg-muted ring-1 ring-foreground/10">
                    <Loader2Icon className="size-5 animate-spin text-muted-foreground" aria-label="Байршуулж байна" />
                  </div>
                ))}
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    addFiles(e.dataTransfer.files);
                  }}
                  className="flex aspect-4/5 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-foreground/20 p-3 text-center text-xs text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-muted/50"
                >
                  <ImagePlusIcon className="size-5" />
                  <span>
                    <span className="font-medium text-foreground">Байршуулах</span> эсвэл чирж оруулах
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = ""; // so picking the same file again still fires
                    }}
                  />
                </label>
              </div>

              <div className="mt-6 flex items-center gap-4 border-t pt-6">
                <div className="relative aspect-4/5 w-20 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
                  {video ? (
                    <video key={video} src={video} muted loop autoPlay playsInline className="size-full object-cover" />
                  ) : (
                    <VideoIcon className="absolute inset-0 m-auto size-5 text-muted-foreground" />
                  )}
                </div>
                <div className="grid gap-2">
                  <div>
                    <p className="text-sm font-medium">Видео</p>
                    <p className="text-xs text-muted-foreground">
                      {videoProgress !== null ? `Байршуулж байна… ${videoProgress}%` : video ? "Зургуудын дараа тоглогдоно." : "Заавал биш. Богино бичлэг, 100 MB хүртэл."}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <label className={cn(buttonVariants({ variant: "outline", size: "xs" }), "cursor-pointer", videoProgress !== null && "pointer-events-none opacity-50")}>
                      {videoProgress !== null ? <Loader2Icon className="animate-spin" /> : <VideoIcon />}
                      {video ? "Солих" : "Видео байршуулах"}
                      <input
                        type="file"
                        accept="video/*"
                        className="sr-only"
                        disabled={videoProgress !== null}
                        onChange={(e) => {
                          addVideo(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {video && videoProgress === null && (
                      <Button type="button" variant="ghost" size="xs" onClick={() => setVideo("")}>
                        Хасах
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Хувилбарууд</CardTitle>
              <CardDescription>
                {variants.length} хувилбар · нийт {totalStock} ширхэг нөөцөд
              </CardDescription>
              <CardAction>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setVariants((vs) => [...vs, { sku: "", color: "", size: "", price: vs[0]?.price ?? "", compareAt: "", stock: "0", threshold: String(LOW_STOCK) }])}
                >
                  <PlusIcon /> Хувилбар нэмэх
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="px-0">
              <Table className="[&_input]:h-8">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Өнгө</TableHead>
                    <TableHead>Хэмжээ</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Үнэ (₮)</TableHead>
                    <TableHead>Хуучин үнэ</TableHead>
                    <TableHead>Нөөц</TableHead>
                    <TableHead>Босго</TableHead>
                    <TableHead className="pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {variants.map((v, i) => (
                    <TableRow key={i} className="hover:bg-transparent">
                      <TableCell className="pl-4">
                        <Input aria-label="Өнгө" value={v.color} placeholder="—" onChange={(e) => updateVariant(i, { color: e.target.value })} className="w-24" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Хэмжээ" value={v.size} placeholder="—" onChange={(e) => updateVariant(i, { size: e.target.value })} className="w-14" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="SKU" value={v.sku} onChange={(e) => updateVariant(i, { sku: e.target.value.toUpperCase() })} className="w-28 font-mono text-xs" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Үнэ" type="number" min={0} step={1} value={v.price} onChange={(e) => updateVariant(i, { price: e.target.value })} className="w-24" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Хуучин үнэ" type="number" min={0} step={1} value={v.compareAt} placeholder="—" onChange={(e) => updateVariant(i, { compareAt: e.target.value })} className="w-24" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Нөөц" type="number" min={0} value={v.stock} onChange={(e) => updateVariant(i, { stock: e.target.value })} className="w-16" />
                      </TableCell>
                      <TableCell>
                        <Input aria-label="Нөөцийн босго" type="number" min={0} value={v.threshold} onChange={(e) => updateVariant(i, { threshold: e.target.value })} className="w-14" />
                      </TableCell>
                      <TableCell className="pr-4">
                        <Button type="button" variant="ghost" size="icon-sm" aria-label="Хувилбар хасах" disabled={variants.length === 1} onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))}>
                          <Trash2Icon />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Шинж чанар</CardTitle>
              <CardDescription>Барааны хуудасны &ldquo;Дэлгэрэнгүй&rdquo; хүснэгтэд харагдана.</CardDescription>
              <CardAction>
                <Button type="button" variant="outline" size="sm" onClick={() => setAttributes((a) => [...a, ["", ""]])}>
                  <PlusIcon /> Нэмэх
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-2">
              {attributes.map(([k, v], i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    aria-label="Шинж чанарын нэр"
                    placeholder="Материал"
                    value={k}
                    className="w-48"
                    onChange={(e) => setAttributes((a) => a.map((row, j) => (j === i ? [e.target.value, row[1]] : row)))}
                  />
                  <Input
                    aria-label="Утга"
                    placeholder="Хушны мод"
                    value={v}
                    onChange={(e) => setAttributes((a) => a.map((row, j) => (j === i ? [row[0], e.target.value] : row)))}
                  />
                  <Button type="button" variant="ghost" size="icon" aria-label="Хасах" onClick={() => setAttributes((a) => a.filter((_, j) => j !== i))}>
                    <Trash2Icon />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* ---------------- Side column ---------------- */}
        <div className="grid content-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle>Төлөв</CardTitle>
              <CardAction>
                <ProductStatusBadge status={status} />
              </CardAction>
            </CardHeader>
            <CardContent>
              <Select items={STATUS_ITEMS} value={status} onValueChange={(v) => v && setStatus(v as ProductStatus)}>
                <SelectTrigger className="w-full" aria-label="Төлөв">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_ITEMS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-2 text-xs text-muted-foreground">
                {status === "active" ? "Дэлгүүр, хайлтад харагдана." : status === "draft" ? "Нийтлэх хүртэл нуугдана." : "Нуугдсан; захиалгын түүхэнд хадгалагдана."}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ангилал</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field label="Ангилал" id="category">
                <Select items={CATEGORY_ITEMS} value={category} onValueChange={(v) => v && setCategory(v)}>
                  <SelectTrigger id="category" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_ITEMS.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Брэнд" id="brand">
                <Input id="brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
              </Field>
              <Field label="Шошго" id="tags" hint="Enter дарж нэмнэ.">
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((t) => (
                    <span key={t} className="inline-flex h-6 items-center gap-1 rounded-full bg-secondary pr-1 pl-2.5 text-xs">
                      {t}
                      <button type="button" aria-label={`${t} хасах`} onClick={() => setTags(tags.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-foreground/10">
                        <XIcon className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <Input
                  id="tags"
                  value={tagDraft}
                  placeholder="Шошго нэмэх"
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                />
              </Field>
            </CardContent>
          </Card>

          <Card className="md:col-span-2 xl:col-span-1">
            <CardHeader>
              <CardTitle>Хайлтын системд</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="rounded-lg bg-background p-3 ring-1 ring-foreground/10">
                <p className="truncate text-xs text-muted-foreground">/products/{slug || "shine-baraa"}</p>
                <p className="mt-0.5 truncate text-base text-sky-900">{metaTitle || name || "Барааны гарчиг"}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{metaDescription || "Хайлтын үр дүнд харагдах тайлбарыг бичнэ үү."}</p>
              </div>
              <Field label="Meta гарчиг" id="meta-title" hint={`${metaTitle.length}/60`}>
                <Input id="meta-title" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} disabled={generating} />
              </Field>
              <Field label="Meta тайлбар" id="meta-description" hint={`${metaDescription.length}/155`}>
                <Textarea id="meta-description" rows={3} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} disabled={generating} />
              </Field>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ---------------- Sticky save bar ---------------- */}
      <div className="fixed right-0 bottom-0 left-60 z-30 border-t bg-background/95 backdrop-blur">
        <div className="flex h-16 items-center gap-2 px-8">
          <p className="mr-auto text-sm text-muted-foreground">{isNew ? "Шинэ бараа, хадгалаагүй" : `${product.name}-ийг засаж байна`}</p>
          {!isNew && status !== "archived" && (
            <AlertDialog open={archiveOpen} onOpenChange={setArchiveOpen}>
              <AlertDialogTrigger render={<Button type="button" variant="ghost" />}>
                <ArchiveIcon /> Архивлах
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{product.name}-ийг архивлах уу?</AlertDialogTitle>
                  <AlertDialogDescription>Дэлгүүр, хайлтаас нуугдана. Өмнөх захиалгын түүх хадгалагдах бөгөөд хүссэн үедээ сэргээж болно.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Болих</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={async () => {
                      await setProductStatus(product.id, "archived");
                      setStatus("archived");
                      setArchiveOpen(false);
                      toast.success("Архивлалаа", { description: product.name });
                    }}
                  >
                    Архивлах
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <Link href="/admin/products" className={cn(buttonVariants({ variant: "outline" }))}>
            Болих
          </Link>
          <Button type="submit" disabled={saving || uploading > 0 || videoProgress !== null}>
            {saving && <Loader2Icon className="animate-spin" />}
            {isNew ? "Бараа үүсгэх" : "Хадгалах"}
          </Button>
        </div>
      </div>
    </form>
  );
}
