# Maison eshop

Монгол хэрэглэгчдэд зориулсан онлайн дэлгүүр: Next.js 16, Neon Postgres + Neon Auth, Drizzle, Verify.MN (QPay + eBarimt).

## Эхлүүлэх

```bash
npm install
cp .env.example .env.local   # утгуудыг өөрөө бөглөнө; .env.local-ийг хэзээ ч commit хийхгүй
npm run db:migrate
npm run db:seed
npm run dev
```

## Шалгалт

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

`VERIFY_MN_MODE=mock` нь зөвхөн хөгжүүлэлт/preview-д. Production нь `live` горимыг шаардана.

## Ажлын урсгал

Ажил бүрийг тусдаа branch дээр хийж, `main` руу Pull Request нээнэ.
