import Image from "next/image";
import { ShoppingBagIcon } from "lucide-react";

export default function AuthLayout({ children }: LayoutProps<"/auth">) {
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 pt-8 sm:px-6 md:pt-12 lg:grid-cols-2 lg:gap-16">
      <div className="relative hidden min-h-[40rem] overflow-hidden rounded-2xl bg-muted lg:block">
        {/* Placeholder art until licensed photography exists. */}
        <Image src="/placeholder/cove-boucle-lounge-chair-2.svg" alt="" fill sizes="(min-width: 1280px) 600px, 50vw" className="object-cover" loading="eager" unoptimized />
        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent p-10 pt-32 text-white">
          <p className="max-w-sm font-heading text-3xl leading-tight italic">«Цөөн ч чанартай, амьдралд тань тохирох эд зүйлс.»</p>
        </div>
      </div>
      <div className="flex flex-col justify-center lg:py-10">
        <div className="mx-auto w-full max-w-sm">
          {children}
          <p className="mt-8 flex gap-3 rounded-xl bg-secondary p-4 text-xs leading-5 text-muted-foreground">
            <ShoppingBagIcon className="mt-0.5 size-4 shrink-0 text-caramel" />
            Захиалга хийхийн тулд нэвтэрсэн байх шаардлагатай. Нэвтрэхэд сагсанд байгаа бараа тань хэвээр үлдэнэ.
          </p>
        </div>
      </div>
    </div>
  );
}
