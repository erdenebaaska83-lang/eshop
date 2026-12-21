# Maison eshop

Монгол хэрэглэгчдэд зориулсан онлайн дэлгүүр. Ашигласан технологи:

- Next.js 16
- Neon Postgres + Neon Auth
- Drizzle
- Verify.MN (QPay + eBarimt)
- Resend
- OpenAI (AI stylist)
- Netlify (байршуулалт, OpenNext adapter; cron нь `netlify/functions/reconcile.mts`)

## Эхлүүлэх

```bash
npm install
cp .env.example .env.local   # утгуудыг өөрөө бөглөнө; .env.local-ийг хэзээ ч commit хийхгүй
npm run db:migrate
npm run db:seed              # зөвхөн dev/test өгөгдлийн санд
npm run dev
```

- Локал дээр жинхэнэ зураг харах: `npm run ref:images` ажиллуулаад `npm run dev`-ийг дахин эхлүүлнэ. Эталон репогийн зураг, hero видео `public/ref-local/`-д татагдаж, `/placeholder/*.svg`-ийн оронд харагдана. Тэр репод LICENSE байхгүй тул энэ хавтас gitignore-д орсон: commit, deploy хийгдэхгүй. Production-д зургаа Admin → Бараа хэсгээс ImageKit руу upload хийнэ.
- Admin эрх олгох: эхлээд сайт дээр бүртгүүлээд `npm run user:role -- <email> admin` ажиллуулна. Дараа нь гараад дахин нэвтэрнэ.
- `VERIFY_MN_MODE=mock` горимыг зөвхөн хөгжүүлэлт болон preview-д ашиглана. Энэ горимд төлбөрийн хуудсанд "Төлбөр дууриах" товч гарна. Production нь `live` горимыг шаардана.
- `.env.local`-ийн хоосон түлхүүр бүр зөвхөн өөрийн хамаарах боломжийг унтраана:
  - Resend байхгүй бол email илгээхгүй.
  - ImageKit байхгүй бол зураг upload хийхгүй.
  - OpenAI байхгүй бол stylist ажиллахгүй.

## Шалгалт

```bash
npm run typecheck
npm run lint
npm test                           # DB тест DATABASE_URL_TEST (эсвэл DATABASE_URL)-ийг ашиглана
node scripts/check-migrations.mjs  # migration neon_auth schema-д хүрэхгүй эсэх
npm run build
npm run e2e                        # Playwright: build хийсний дараа, mock горимд
```

Анхны удаа `npx playwright install chromium` ажиллуулна. E2E тест өөрийн үүсгэсэн `e2e-*@example.com` хэрэглэгчдийг дуусахдаа устгаж, нөөцийг сэргээнэ.

## CI

Pull Request болон `main` руу push хийх бүрд `.github/workflows/ci.yml` дараахыг ажиллуулна:

- migration guard
- lint
- typecheck
- vitest

GitHub secrets-д Neon **test branch**-ийн `DATABASE_URL_TEST`, `NEON_AUTH_BASE_URL_TEST`, `NEON_AUTH_COOKIE_SECRET_TEST`-ийг нэмбэл DB тест болон `next build` мөн ажиллана. Production-ийн утгыг GitHub-д хэзээ ч бүү оруулаарай.

## Production

Netlify дээр байршуулна. `main` нь production, Pull Request бүр Deploy Preview болно. [docs/production-checklist.md](docs/production-checklist.md)-ийг бүрэн дуусгасны дараа гаргана. Netlify-д environment variables-ийг тохируулах заавар нь checklist-ийн §0-д байгаа.

## Ажлын урсгал

Ажил бүрийг тусдаа branch дээр хийж, `main` руу Pull Request нээнэ. CI ногоон болсны дараа merge хийнэ.
