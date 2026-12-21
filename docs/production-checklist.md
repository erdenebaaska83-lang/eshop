# Production-д гаргахын өмнөх шалгах жагсаалт

Доорх алхмуудыг дуусгасны дараа л `main`-ийг production руу гаргана. Нууц утгуудыг зөвхөн Netlify → Project configuration → Environment variables хэсэгт өөрөө оруулна. Код, git, чат, лог руу хэзээ ч бичихгүй.

## 0. Netlify

- [ ] Netlify нь Next.js-ийг OpenNext adapter-аар автоматаар build хийнэ. Тохиргоо нь [netlify.toml](../netlify.toml)-д байгаа.
- [ ] Environment variables-ийг deploy context тус бүрээр оруулна:
  - **Production**: live утгууд.
  - **Deploy Previews / Branch deploys**: `VERIFY_MN_MODE=mock`. Боломжтой бол Neon-ийн тусдаа preview branch-ийн өгөгдлийн сан ашиглана.
- [ ] Scope нь **Builds** ба **Functions** хоёуланг агуулах ёстой. `netlify.toml`-д бичсэн утга functions-д хүрэхгүй.
- [ ] Хувьсагч өөрчилсний дараа шинэ deploy хийнэ (Deploys → Trigger deploy). Хуучин deploy хуучин утгаа хадгалдаг.
- [ ] Build-д доод тал нь дараах утгууд хэрэгтэй. Эдгээргүй бол `next build` унана:
  - `DATABASE_URL`
  - `NEON_AUTH_BASE_URL`
  - `NEON_AUTH_COOKIE_SECRET`
  - `NEXT_PUBLIC_APP_URL`
- [ ] Production-ийг Netlify-ийн `CONTEXT=production`-оор таньдаг. Энэ утга build үед кодонд шингэдэг тул тусад нь тохируулах шаардлагагүй.

## 1. Verify.MN (QPay + eBarimt)

- [ ] Verify.MN-д бүртгүүлж, төсөл үүсгэнэ. Брэндийн баталгаажуулалт дуусах ёстой.
- [ ] QPay-г идэвхжүүлж, хүлээн авах байгууллагын дансаа холбоно. 2%-ийн төлөвлөгөөг сонгоно.
- [ ] eBarimt-ийн борлуулагчаар бүртгүүлнэ (einvoice.ebarimt.mn). Verify.MN-ийн үлдэгдлээ цэнэглэнэ: баримт олгох, цуцлах бүрд 20₮ хасагдана. Үлдэгдэл дуусвал баримт олгогдохгүй.
- [ ] Төслийн "Холболт" хэсгээс API key болон callback-ийн нууцыг авч Netlify-д (Production context) оруулна:
  - `VERIFY_MN_MODE=live`
  - `VERIFY_MN_API_KEY`: `vrf_`-ээр эхэлнэ.
  - `VERIFY_MN_CALLBACK_SECRET`
- [ ] `NEXT_PUBLIC_APP_URL`-д `https://` бүхий жинхэнэ домэйноо оруулна. Live горимд QPay callback https шаарддаг.
- [ ] Production-оос өмнө түр live горимтой branch deploy дээр 100₮-ийн бодит гүйлгээ хийж дараахыг шалгана:
  - захиалга "Төлөгдсөн" болох
  - eBarimt олгогдох
  - баталгаажуулах email ирэх
  - Admin-аас буцаалт хийхэд баримт цуцлагдах
- [ ] Callback-ийн нууцыг солих бол хуучныг нь `VERIFY_MN_CALLBACK_SECRET_PREVIOUS`-д түр үлдээнэ.

> Production-д `VERIFY_MN_MODE=mock` байвал апп ачаалахдаа алдаа өгнө. Энэ нь санаатай хамгаалалт.

## 2. Өгөгдлийн сан ба нэвтрэлт (Neon)

- [ ] Production branch дээр `npm run db:migrate` ажиллуулна. Seed захиалгыг production-д **хэзээ ч** оруулахгүй.
- [ ] Neon Auth-д production домэйноо trusted domain болгож нэмнэ.
- [ ] Google OAuth-ийг production client ID-гаар тохируулж, нэвтрэлтийг туршина.
- [ ] Эхний admin-ийг бүртгүүлсний дараа `npm run user:role -- <email> admin` ажиллуулна.
- [ ] Автомат тестэд зориулж тусдаа Neon **test branch** үүсгэнэ (доорх §7).

## 3. Email (Resend)

- [ ] Resend дээр домэйноо баталгаажуулна (SPF, DKIM).
- [ ] Netlify-д `RESEND_API_KEY`, `EMAIL_FROM` (жишээ нь `Maison <orders@домэйн.mn>`), `ADMIN_ALERT_EMAIL`-ийг оруулна. Production-д эдгээр нь заавал байх ёстой.

## 4. Cron

- [ ] `CRON_SECRET`-д 16-аас дээш тэмдэгттэй санамсаргүй утга оруулна. Scope-д **Functions** заавал багтана.
- [ ] Netlify → Logs → Functions хэсгээс `reconcile` scheduled function 5 минут тутам ажиллаж байгааг шалгана. Лог дээр `[cron] reconcile ok` гарах ёстой.
  - Энэ cron хугацаа дууссан hold-ийг суллаж, төлбөр, eBarimt, email-ийг дахин оролдоно.
  - Scheduled function бүх Netlify төлөвлөгөөнд ажиллана, гэхдээ зөвхөн нийтлэгдсэн production deploy дээр.
  - Нэг удаагийн ажиллагаа 30 секундээс хэтрэхгүй. Үлдсэн ажил дараагийн удаад үргэлжилнэ.

## 5. AI stylist ба хамгаалалт

- [ ] OpenAI-ийн дансаа цэнэглэж, сарын зардлын дээд хязгаар тогтооно. `OPENAI_API_KEY`-г оруулна.
- [ ] Fingerprint дээр Bot Detection-ийг асааж, production домэйноо нэмнэ. Дараах түлхүүрүүдийг оруулна:
  - `NEXT_PUBLIC_FINGERPRINT_PUBLIC_API_KEY`
  - `FINGERPRINT_SECRET_API_KEY`
  - `NEXT_PUBLIC_FINGERPRINT_REGION`
  - `FINGERPRINT_RULESET_ID`

## 6. Контент ба хууль эрх зүй

- [ ] Нөхцөл, нууцлал, хүргэлт/буцаалтын хуудсыг хуульчаар хянуулж, `[хаалтанд]` байгаа бүх утгыг бөглөөд "Ноорог" тэмдэглэгээг арилгана.
- [ ] `src/lib/config.ts`-ийн `SUPPORT_EMAIL`, `SUPPORT_PHONE`-ийг жинхэнэ утгаар солино.
- [ ] Placeholder зураг, бичвэр, жишээ сэтгэгдлийг өөрийн контентоор солих эсвэл нууна. "Жишээ" гэсэн mock дэлгэцүүдийг шалгана.
- [ ] ImageKit-ийн түлхүүрүүдийг оруулна:
  - `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`
  - `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY`
  - `IMAGEKIT_PRIVATE_KEY`

  Тэгээд Admin-аас зураг upload хийж туршина.

## 7. CI (GitHub Actions)

- [ ] GitHub → Settings → Secrets and variables → Actions хэсэгт **test branch-ийн** утгуудыг нэмнэ. Production-ийн утгыг биш:
  - `DATABASE_URL_TEST`
  - `NEON_AUTH_BASE_URL_TEST`
  - `NEON_AUTH_COOKIE_SECRET_TEST`

  Эдгээрийг нэмсний дараа DB тест болон `next build` CI-д ажиллана.
- [ ] `main` branch-д "CI заавал ногоон байх" дүрэм (branch protection) тавина.

## 8. Эцсийн шалгалт

- [ ] Дараах шалгалтууд бүгд ногоон гарна:
  - `npm run typecheck`
  - `npm run lint`
  - `npm test`
  - `npm run build`
  - `npm run e2e`
- [ ] Утас болон desktop дээр гол урсгалыг гараар шалгана: бараа хайх → сагс → нэвтрэх → төлбөр → захиалгын түүх.
- [ ] OneDrive дахь хуучин хуулбарыг устгана. Ажлын хуулбар нь `C:\dev\eshop`.
