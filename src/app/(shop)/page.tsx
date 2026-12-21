import Image from "next/image";
import Link from "next/link";
import { ArrowRightIcon, ArrowUpIcon, CameraIcon, MessageCircleIcon, ReceiptTextIcon, ScaleIcon, ShieldCheckIcon, SparklesIcon, StarIcon, TruckIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { HeroScroll } from "@/components/shop/hero-scroll";
import { LogoMark } from "@/components/shop/logo";
import { ProductCard } from "@/components/shop/product-card";
import { Eyebrow, SectionHeading } from "@/components/shop/section-heading";
import { GIFTS_HREF } from "@/lib/catalog";
import { FREE_SHIPPING_THRESHOLD_MNT, GIFT_THRESHOLD_MNT, STORE_NAME } from "@/lib/config";
import { getCatalog } from "@/server/catalog";
import { cn, formatPrice } from "@/lib/utils";

const PERKS = [
  { icon: TruckIcon, title: "Үнэгүй хүргэлт", text: `${formatPrice(FREE_SHIPPING_THRESHOLD_MNT)}-өөс дээш, УБ хотод` },
  { icon: ShieldCheckIcon, title: "Найдвартай төлбөр", text: "QPay (Verify.MN)" },
  { icon: ReceiptTextIcon, title: "И-баримт", text: "Автоматаар олгоно" },
  { icon: SparklesIcon, title: "AI стилист", text: "Юу ч асуугаарай" },
];

const AI_FEATURES = [
  { icon: MessageCircleIcon, title: "Энгийн үгээр асуу", text: `“${formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош дулаахан бэлэг” гэвэл ямар ч шүүлтүүрээс илүү.` },
  { icon: CameraIcon, title: "Зургаар хайх", text: "Таалагдсан зүйлийнхээ зургийг оруулахад ижил төрхтэй барааг олно." },
  { icon: ScaleIcon, title: "Зэрэгцүүлж харьцуулах", text: "Дөрөв хүртэлх барааг сонгоход аль нь танд тохирохыг товч дүгнэнэ." },
];

// Sample testimonials (placeholder copy, labelled as such on the page); replace with real customer quotes before launch.
const TESTIMONIALS = [
  { name: "Ану Б.", product: "Dune шавар ваар", quote: "Бодит байдал дээр бүр илүү гоё. Паалангийн зөөлөн толбо өглөөний гэрэлд гялалзана." },
  { name: "Тэмүүлэн Г.", product: "Нугалаастай маалинган ширээний дэнлүү", quote: "Уншлагын дэнлүү хайж байгаагаа туслахад хэлэхэд хэдхэн секундэд оллоо. Савлагаа нь ч гоё." },
  { name: "Сарнай Д.", product: "Мериносын ноосон цамц", quote: "Миний өмсөж байсан хамгийн зөөлөн цамц. Цайвар шаргалыг нь аваад долоо хоногийн дараа дахиад нэгийг авсан." },
];

export default async function Home() {
  const { products, categories } = await getCatalog();
  const featuredProducts = products.slice(0, 4);
  const heroProduct = products.find((p) => p.slug === "pleated-linen-table-lamp") ?? products[0];
  const giftPicks = products.filter((p) => p.priceMnt < GIFT_THRESHOLD_MNT && p.stock > 0).slice(0, 2);
  return (
    <div className="space-y-24 md:space-y-32">
      {/* Hero + perks: the perks card overlaps the bottom edge of the full-bleed hero */}
      <div>
        {/* No licensed video yet: HeroScroll shows the still poster. Locally, `npm run ref:images` supplies the reference video. */}
        <HeroScroll src={process.env.NEXT_PUBLIC_REF_HERO_VIDEO || undefined} poster="/placeholder/hero.svg">
          <div className="relative mx-auto flex w-full max-w-7xl items-start px-4 pt-32 transition-colors duration-700 group-data-night/hero:text-background sm:px-6 md:items-center md:pt-18">
            <div className="max-w-xl space-y-8">
              <Eyebrow className="text-current opacity-75">Өвлийн цуглуулга · 2026</Eyebrow>
              <h1 className="font-heading text-5xl leading-[1.05] font-medium tracking-tight text-balance sm:text-6xl lg:text-7xl">
                <em className="font-normal text-caramel">Өдөр тутмын</em> амьдралд зориулсан эд зүйлс.
              </h1>
              <p className="max-w-md text-lg text-pretty opacity-75">Тавилга, керамик, нэхмэл, сүлжмэл. Удаан сонгож, олон жил хэрэглэхээр урласан.</p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/products"
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "h-12 rounded-full px-7",
                    "transition-colors duration-700 group-data-night/hero:bg-background group-data-night/hero:text-foreground",
                  )}
                >
                  Цуглуулга үзэх <ArrowRightIcon data-icon="inline-end" />
                </Link>
                <Link href="#assistant" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-12 rounded-full bg-background/70 px-6 text-foreground backdrop-blur")}>
                  <SparklesIcon data-icon="inline-start" /> AI стилистээс асуух
                </Link>
              </div>
            </div>
          </div>

          {heroProduct && (
            <div className="absolute inset-x-0 bottom-24 hidden lg:block">
              <div className="mx-auto flex max-w-7xl justify-end px-6">
                <Link
                  href={`/products/${heroProduct.slug}`}
                  className="flex items-center gap-3 rounded-2xl bg-card/90 p-2 pr-4 shadow-lg shadow-primary/10 backdrop-blur transition-transform hover:-translate-y-0.5"
                >
                  <span className="relative size-14 overflow-hidden rounded-xl bg-muted">
                    <Image src={heroProduct.image} alt="" fill sizes="56px" className="object-cover" />
                  </span>
                  <span className="text-sm">
                    <span className="block text-[0.65rem] tracking-[0.2em] text-muted-foreground uppercase">Энэ өрөөнд</span>
                    <span className="block font-medium">{heroProduct.name}</span>
                    <span className="text-muted-foreground">{formatPrice(heroProduct.priceMnt)}</span>
                  </span>
                  <ArrowRightIcon className="ml-2 size-4" />
                </Link>
              </div>
            </div>
          )}
        </HeroScroll>

        {/* Perks: gap-px over bg-border draws the dividers at every breakpoint */}
        <section className="relative mx-auto -mt-12 max-w-7xl px-4 sm:px-6">
          <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border shadow-xl shadow-primary/5 md:grid-cols-4">
            {PERKS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex flex-col items-start gap-3 bg-card p-5 sm:flex-row sm:items-center sm:gap-4 md:justify-center md:p-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary">
                  <Icon className="size-5" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block text-sm font-medium">{title}</span>
                  <span className="block text-xs text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Ангилал" title="Ангиллаар үзэх" href="/products" cta="Бүгдийг үзэх" />
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((c) => (
            <Link key={c.slug} href={`/categories/${c.slug}`} className="group">
              <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
                <Image src={c.image} alt="" fill sizes="(min-width: 1024px) 16vw, (min-width: 640px) 33vw, 50vw" className="object-cover transition-transform duration-700 group-hover:scale-105" />
              </div>
              <p className="mt-3 font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">{c.count} бараа</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Сонгомол" title="Онцлох цуглуулга" href="/products" cta="Бүх бараа" />
        <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
          {featuredProducts.map((p) => (
            <ProductCard key={p.slug} product={p} />
          ))}
        </div>
      </section>

      {/* Promo */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid overflow-hidden rounded-3xl bg-secondary md:grid-cols-2">
          <div className="flex flex-col items-start justify-center gap-6 p-8 sm:p-12 lg:p-16">
            <Eyebrow>Баярын бэлэг</Eyebrow>
            <h2 className="font-heading text-5xl leading-none font-medium tracking-tight lg:text-6xl">
              Бэлгийн <em className="font-normal">сонголт</em>
            </h2>
            <p className="max-w-sm text-pretty text-muted-foreground">
              {formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош үнэтэй, сэтгэл гаргасан бэлгүүд. {formatPrice(FREE_SHIPPING_THRESHOLD_MNT)}-өөс дээш захиалгад Улаанбаатар хотод хүргэлт
              үнэгүй.
            </p>
            <Link href={GIFTS_HREF} className={cn(buttonVariants({ size: "lg" }), "h-12 rounded-full px-7")}>
              Бэлэг сонгох <ArrowRightIcon data-icon="inline-end" />
            </Link>
          </div>
          <div className="relative min-h-72">
            <Image src="/placeholder/gift-edit.svg" alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            <div className="absolute inset-y-0 left-0 hidden w-1/4 bg-linear-to-r from-secondary md:block" />
          </div>
        </div>
      </section>

      {/* AI assistant teaser */}
      <section id="assistant" className="mx-auto grid max-w-7xl scroll-mt-28 items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-20">
        <div className="space-y-8">
          <Eyebrow>AI стилисттэй танилц</Eyebrow>
          <h2 className="font-heading text-4xl leading-[1.08] font-medium tracking-tight text-balance sm:text-5xl">
            Дэлгүүр хэсэхэд <em className="font-normal text-caramel">жаахан</em> тусламж.
          </h2>
          <p className="max-w-md text-lg text-pretty text-muted-foreground">
            Хайж буй зүйлээ өөрийн үгээр бичээрэй. Туслах бүх цуглуулгаас хайж, зөвхөн бэлэн байгаа, төсөвт тань багтах барааг санал болгоно.
          </p>
          <ul className="space-y-6">
            {AI_FEATURES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full border bg-card">
                  <Icon className="size-5" strokeWidth={1.5} />
                </span>
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="block text-sm text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Static preview of the chat widget (sample conversation) */}
        <div className="rounded-3xl border bg-card shadow-2xl shadow-primary/10">
          <div className="flex items-center gap-3 border-b px-5 py-4">
            <span className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground">
              <LogoMark className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-medium">{STORE_NAME} туслах</span>
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-1.5 rounded-full bg-emerald-500" /> Жишээ харилцан яриа
              </span>
            </span>
          </div>
          <div className="space-y-4 p-5">
            <p className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-sm text-primary-foreground">
              Эгчдээ {formatPrice(GIFT_THRESHOLD_MNT)}-өөс доош бэлэг хэрэгтэй байна. Дулаахан зүйлд дуртай.
            </p>
            <div className="max-w-[92%] space-y-3">
              <p className="w-fit rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm">Сайхан санаа! Бэлэн байгаа, төсөвт багтах хоёр санал:</p>
              <div className="grid grid-cols-2 gap-3">
                {giftPicks.map((p) => (
                  <Link key={p.slug} href={`/products/${p.slug}`} className="group rounded-xl border bg-background p-2 transition-colors hover:border-ring">
                    <span className="relative block aspect-square overflow-hidden rounded-lg bg-muted">
                      <Image src={p.image} alt="" fill sizes="200px" className="object-cover" />
                    </span>
                    <span className="mt-2 block truncate px-1 text-xs font-medium">{p.name}</span>
                    <span className="flex items-center justify-between px-1 pb-1 text-xs text-muted-foreground">
                      {formatPrice(p.priceMnt)}
                      <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
          <div aria-hidden className="m-3 mt-0 flex items-center gap-3 rounded-full border bg-background py-1.5 pr-1.5 pl-4 text-sm text-muted-foreground">
            Бэлэг, төсөв, хэв маягаа бичээрэй…
            <CameraIcon className="ml-auto size-4" />
            <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
              <ArrowUpIcon className="size-4" />
            </span>
          </div>
        </div>
      </section>

      {/* Testimonials (sample) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Жишээ сэтгэгдэл" title="Гэр бүрт хайртай" />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {TESTIMONIALS.map((r) => (
            <figure key={r.name} className="flex flex-col gap-6 rounded-2xl border bg-card p-7">
              <div className="flex gap-0.5" role="img" aria-label="5-аас 5 од">
                {Array.from({ length: 5 }, (_, i) => (
                  <StarIcon key={i} className="size-4 fill-caramel text-caramel" />
                ))}
              </div>
              <blockquote className="font-heading text-xl leading-snug text-pretty">“{r.quote}”</blockquote>
              <figcaption className="mt-auto flex items-center gap-3 text-sm">
                <span className="grid size-10 place-items-center rounded-full bg-secondary font-medium">{r.name[0]}</span>
                <span>
                  <span className="block font-medium">{r.name}</span>
                  <span className="block text-xs text-muted-foreground">Жишээ сэтгэгдэл · {r.product}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}
