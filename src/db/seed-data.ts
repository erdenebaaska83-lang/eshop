// Seed data for scripts/seed.ts — the repo's catalog translated to Mongolian, priced in MNT (USD × 2,500, approved).
// Plain data, no imports: plain Node runs this file.
// Images are placeholder SVGs (public/placeholder) until real product photography is licensed (plan R9).
// Reviews, customers and orders are FICTIONAL sample content — never load seed orders into production.

type Color = { name: string; code: string; hex: string; image?: string };
type SeedProduct = {
  slug: string;
  name: string;
  category: string;
  priceMnt: number;
  compareAtMnt?: number;
  image: string;
  gallery: string[];
  colors?: Color[];
  sizes?: string[];
  soldOutSizes?: string[];
  stock: number;
  isNew?: boolean;
  description: string;
  highlights: string[];
  specs: [string, string][];
};
type Status = "pending" | "paid" | "processing" | "shipped" | "delivered" | "cancelled" | "refunded" | "partially_refunded";
type SeedOrder = {
  status: Status;
  items: { slug: string; options?: string; qty: number }[];
  shipping?: "standard" | "express";
  refundedMnt?: number;
  events: { status: Status; at: string; note?: string }[];
};

const img = (name: string) => `/placeholder/${name}.svg`;

export const categories = [
  { slug: "living", name: "Тавилга", image: img("cat-living"), blurb: "Амьдарч буй өрөөндөө зориулсан зөөлөн хэлбэртэй, уран баримал мэт тавилга." },
  { slug: "lighting", name: "Гэрэлтүүлэг", image: img("cat-lighting"), blurb: "Маалинга, чулуу, цаасаар бүтсэн дулаан, зөөлөн гэрэл." },
  { slug: "ceramics", name: "Керамик", image: img("cat-ceramics"), blurb: "Ширээ, тавиурт зориулсан гараар эргүүлсэн шавар эдлэл." },
  { slug: "textiles", name: "Нэхмэл эдлэл", image: img("cat-textiles"), blurb: "Өрөө бүрийг зөөлрүүлэх ноос, маалинга, хөвөн нэхмэл." },
  { slug: "knitwear", name: "Сүлжмэл хувцас", image: img("cat-knitwear"), blurb: "Олон жил өмсөхөөр урласан мериносын ноос, ноолуур, ноосон сүлжмэл." },
  { slug: "accessories", name: "Аксессуар", image: img("cat-accessories"), blurb: "Өдөр бүр хэрэглэх чимээгүй, чанартай эд зүйлс." },
];

const SHIPPING_SPEC: [string, string] = ["Хүргэлт", "Улаанбаатар хотод · 200,000₮-өөс дээш үнэгүй · 2–3 хоногт"];

export const products: SeedProduct[] = [
  {
    slug: "arc-walnut-side-table",
    name: "Arc хушган хажуугийн ширээ",
    category: "living",
    priceMnt: 850_000,
    compareAtMnt: 1_050_000,
    image: img("arc-walnut-side-table"),
    gallery: [img("arc-walnut-side-table"), img("arc-walnut-side-table-2")],
    stock: 14,
    description:
      "Америк хушган модны нэг хэсгээс эргүүлж урласан Arc хажуугийн ширээ нь аль ч талаас харахад гоё, элсэн цаг мэт зөөлөн хөлтэй. Буйдан, уншлагын сандлын хажууд тохирох хэмжээтэй бөгөөд дэнлүү, ном, халуун ундааны аяга багтана.",
    highlights: ["Америк хушган модоор цул эргүүлсэн", "Гараар түрхсэн байгалийн тосон өнгөлгөө", "Бүрэн угсарсан байдлаар хүргэгдэнэ"],
    specs: [
      ["Материал", "Америк хушга, байгалийн тосон өнгөлгөө"],
      ["Хэмжээ", "Ø 45 × Ө 52 см"],
      ["Жин", "9.5 кг"],
      ["Арчилгаа", "Зөөлөн хуурай даавуугаар арчина. Жилд нэг тослоно."],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "pleated-linen-table-lamp",
    name: "Нугалаастай маалинган ширээний дэнлүү",
    category: "lighting",
    priceMnt: 375_000,
    image: img("pleated-linen-table-lamp"),
    gallery: [img("pleated-linen-table-lamp"), img("pleated-linen-table-lamp-2")],
    stock: 4,
    description:
      "Шавар суурин дээр гараар нугалсан зааны ясан өнгийн маалинган бүрхүүлтэй дэнлүү. Асаахад маалинга зөөлөн шаргал туяа цацруулж, оройн тайван цагт зориулсан дулаан гэрэл тусгана.",
    highlights: ["Гараар нугалсан Бельгийн маалинган бүрхүүл", "Гараар паалантсан судалтай шавар суурь", "Гэрэл тохируулагчтай, 2700K дулаан гэрлийн чийдэнтэй"],
    specs: [
      ["Материал", "Шавар суурь, маалинган бүрхүүл"],
      ["Хэмжээ", "Ø 36 × Ө 54 см"],
      ["Чийдэн", "E27, 8W LED, 2700K (дагалдана)"],
      ["Утас", "2 м даавуун утас, гэрэл тохируулагчтай"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "dune-stoneware-vase",
    name: "Dune шавар ваар",
    category: "ceramics",
    priceMnt: 170_000,
    image: img("dune-stoneware-vase"),
    gallery: [img("dune-stoneware-vase"), img("dune-stoneware-vase-2")],
    stock: 32,
    description: "Зөөлөн толботой, хуурай элсний өнгийн паалантай өндөр, нарийхан ваар. Дангаараа ч гоё, нэг хатаасан мөчиртэй бол бүр ч сайхан.",
    highlights: ["Ваарны дугуйгаар урласан тул нэг бүр нь өвөрмөц", "Толботой, гөлгөр бус элсэн паалан", "Дотор тал нь паалантай, ус гоожихгүй"],
    specs: [
      ["Материал", "Шавар (stoneware)"],
      ["Хэмжээ", "Ø 9 × Ө 34 см"],
      ["Арчилгаа", "Зөвхөн гараар угаана"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "merino-crew-sweater",
    name: "Мериносын ноосон цамц",
    category: "knitwear",
    priceMnt: 245_000,
    compareAtMnt: 320_000,
    image: img("merino-crew-sweater"),
    gallery: [img("merino-crew-sweater"), img("merino-crew-sweater-2")],
    colors: [
      { name: "Цайвар шаргал", code: "OAT", hex: "#d8ccbb", image: img("merino-crew-sweater") },
      { name: "Нүүрсэн саарал", code: "CHA", hex: "#4a4744", image: img("merino-crew-sweater-charcoal") },
    ],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["XL"],
    stock: 41,
    description:
      "Маш нарийн мериносын ноосоор сүлжсэн өдөр тутмын цамц: давхарлан өмсөхөд хөнгөн, дангаар нь өмсөхөд дулаан. Биеийн хэсэг сул, ханцуй болон захын хэсэг нямбай судалтай.",
    highlights: ["100% маш нарийн мериносын ноос, 17.5 микрон", "Сул загвар: давчуу өмсөх бол нэг размер багаар", "Ноосны горимоор машинд угааж болно"],
    specs: [
      ["Материал", "100% мериносын ноос"],
      ["Загвар", "Сул. Загвар өмсөгч 178 см, S размер өмссөн."],
      ["Арчилгаа", "Хүйтэн усаар ноосны горимоор угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Итали"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cove-boucle-lounge-chair",
    name: "Cove буклэ амралтын сандал",
    category: "living",
    priceMnt: 3_225_000,
    image: img("cat-living"),
    gallery: [img("cat-living"), img("cove-boucle-lounge-chair-2")],
    stock: 6,
    isNew: true,
    description:
      "Цөцгийн өнгийн бүдүүн ширхэгтэй буклэ даавуугаар бүрсэн, цул царс модон хөлтэй гүнзгий амралтын сандал. Бөөрөнхий түшлэг нь түшлэгтэй сандлын овор хэмжээгүйгээр таныг тэврэх мэт.",
    highlights: ["Ноосон холимог буклэ бүрээс", "Цул царс модон хөл", "Хотойдоггүй, өндөр уян харимхай хөөсөн суудал"],
    specs: [
      ["Материал", "Ноосон холимог буклэ, цул царс, HR хөөс"],
      ["Хэмжээ", "Ө 78 × Г 80 × Ө 74 см · Суудлын өндөр 42 см"],
      ["Арчилгаа", "Зөөлөн тоос сорогчоор цэвэрлэж, толбыг зөөлөн савангаар арилгана."],
      ["Үйлдвэрлэсэн", "Португал"],
      ["Хүргэлт", "Байранд нь хүргэж, байрлуулна · 2–3 долоо хоногт"],
    ],
  },
  {
    slug: "travertine-dome-lamp",
    name: "Травертин бөмбөгөр дэнлүү",
    category: "lighting",
    priceMnt: 720_000,
    image: img("cat-lighting"),
    gallery: [img("cat-lighting"), img("travertine-dome-lamp-2")],
    stock: 9,
    isNew: true,
    description: "Өнгөлсөн травертин чулуун багана дээр зөөлөн маалинган бөмбөгөр бүрхүүлтэй дэнлүү. Суурь бүрийг нэг чулуунаас зүсдэг тул хээ нь зөвхөн танд л байна.",
    highlights: ["Италийн өнгөлсөн травертин суурь", "Маалинган бөмбөгөр бүрхүүл", "Гэрэл тохируулагчтай, 2700K дулаан гэрлийн чийдэнтэй"],
    specs: [
      ["Материал", "Травертин, маалинга, гууль эд анги"],
      ["Хэмжээ", "Ø 38 × Ө 48 см"],
      ["Чийдэн", "E27, 8W LED, 2700K (дагалдана)"],
      ["Үйлдвэрлэсэн", "Итали"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "terra-vase-trio",
    name: "Terra гурван ваарны иж бүрдэл",
    category: "ceramics",
    priceMnt: 310_000,
    image: img("cat-ceramics"),
    gallery: [img("cat-ceramics"), img("terra-vase-trio-2")],
    stock: 18,
    description: "Цөцгий, толботой элс, терракота өнгийн, хамт байрлуулахаар паалантсан гараар урласан гурван ваар. Цуглуулж тавих ч, тавиур дээр тусад нь байрлуулах ч болно.",
    highlights: ["Гурван өөр өндөртэй иж бүрдэл", "Гөлгөр бус болон торгомсог паалан", "Дотор тал нь паалантай, ус гоожихгүй"],
    specs: [
      ["Материал", "Шавар (stoneware)"],
      ["Хэмжээ", "Ө 16, 24, 30 см"],
      ["Арчилгаа", "Зөвхөн гараар угаана"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "waffle-wool-throw",
    name: "Вафль нэхээстэй ноосон хөнжил",
    category: "textiles",
    priceMnt: 240_000,
    image: img("cat-textiles"),
    gallery: [img("cat-textiles"), img("waffle-wool-throw-2")],
    colors: [{ name: "Цөцгий", code: "OML", hex: "#d9cdb9" }],
    stock: 27,
    description:
      "Зөөлөн хурганы ноосоор гүн вафль хээтэй нэхсэн, нямбай захтай хөнжил. Буйдан дээр хоёр хүнд хүрэлцэхүйц том, орны хөлд тавихад хөнгөн.",
    highlights: ["100% хурганы ноос", "130 × 180 см, хоёр хүнд хүрэлцэнэ", "Португалийн гэр бүлийн нэхмэлийн үйлдвэрт нэхсэн"],
    specs: [
      ["Материал", "100% хурганы ноос"],
      ["Хэмжээ", "130 × 180 см"],
      ["Арчилгаа", "Хими цэвэрлэгээ эсвэл хүйтэн усаар гараар угаана"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cable-knit-cardigan",
    name: "Гинжин хээтэй сүлжмэл кардиган",
    category: "knitwear",
    priceMnt: 420_000,
    image: img("cat-knitwear"),
    gallery: [img("cat-knitwear"), img("cable-knit-cardigan-2")],
    colors: [{ name: "Тэмээн хүрэн", code: "CAM", hex: "#a8784b" }],
    sizes: ["XS", "S", "M", "L", "XL"],
    soldOutSizes: ["XS"],
    stock: 22,
    isNew: true,
    description: "Жинхэнэ эвэр товчтой, дулаан тэмээн хүрэн ноосоор бүдүүн гинжин хээтэй сүлжсэн кардиган. Бага зэрэг сул оёсон тул бүх зүйл дээр давхарлан өмсөж болно.",
    highlights: ["80% ноос, 20% альпака", "Жинхэнэ эвэр товч", "Сул загвар: ердийн размераа сонгоно"],
    specs: [
      ["Материал", "80% ноос, 20% альпака"],
      ["Загвар", "Сул"],
      ["Арчилгаа", "Хүйтэн усаар гараар угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "everyday-leather-tote",
    name: "Өдөр тутмын арьсан цүнх",
    category: "accessories",
    priceMnt: 610_000,
    image: img("cat-accessories"),
    gallery: [img("cat-accessories"), img("everyday-leather-tote-2")],
    colors: [{ name: "Шар хүрэн", code: "TAN", hex: "#b07a4a" }],
    stock: 3,
    description: "Ургамлын аргаар идээлсэн арьсаар хийсэн, доторлогоогүй хатуу хэлбэртэй цүнх. Өдөр бүр үүрэх тусам бараан өнгөтэй, зөөлөн болно. 15 инчийн зөөврийн компьютер болон бусад бүх зүйл багтана.",
    highlights: ["Ургамлын аргаар идээлсэн бүтэн арьс", "15 инчийн зөөврийн компьютер багтана", "Дотор цахилгаан халаастай"],
    specs: [
      ["Материал", "Ургамлын аргаар идээлсэн бүтэн арьс"],
      ["Хэмжээ", "Ө 40 × Ө 34 × Г 14 см · Бариулын уналт 24 см"],
      ["Арчилгаа", "Хэдэн сар тутам арьсны тос түрхэнэ"],
      ["Үйлдвэрлэсэн", "Испани"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "speckled-mug-set",
    name: "Толботой аяга, 2 ширхэг",
    category: "ceramics",
    priceMnt: 105_000,
    image: img("speckled-mug-set"),
    gallery: [img("speckled-mug-set"), img("speckled-mug-set-2")],
    stock: 60,
    isNew: true,
    description: "Толботой цөцгийн өнгийн паалантай, ёроолдоо түүхий шаврыг нь үлдээсэн хоёр том шавар аяга. Сайн аяга ямар байх ёстой яг тийм — гарт хүндэвтэр.",
    highlights: ["2 ширхэг, тус бүр 350 мл", "Аяга угаагч, богино долгионы зууханд тохиромжтой", "Түүхий шавар ёроол"],
    specs: [
      ["Материал", "Шавар (stoneware)"],
      ["Багтаамж", "Тус бүр 350 мл"],
      ["Арчилгаа", "Аяга угаагч, богино долгионы зууханд тохиромжтой"],
      ["Үйлдвэрлэсэн", "Португал"],
      SHIPPING_SPEC,
    ],
  },
  {
    slug: "cashmere-rib-beanie",
    name: "Судалтай ноолууран малгай",
    category: "accessories",
    priceMnt: 145_000,
    image: img("cashmere-rib-beanie"),
    gallery: [img("cashmere-rib-beanie"), img("cashmere-rib-beanie-2")],
    colors: [{ name: "Цөцгий", code: "OML", hex: "#d6c9b5" }],
    stock: 35,
    description: "Гүн эргүүлгэтэй, цэвэр ноолуураар судалтай сүлжсэн зөөлөн малгай. Өвлийн турш гар сунгах жижиг тансаглал.",
    highlights: ["100% A зэрэглэлийн ноолуур", "Гүн эргүүлгэтэй", "Нэг размер"],
    specs: [
      ["Материал", "100% ноолуур"],
      ["Размер", "Нэг размер"],
      ["Арчилгаа", "Хүйтэн усаар гараар угааж, дэлгэж хатаана."],
      ["Үйлдвэрлэсэн", "Шотланд"],
      SHIPPING_SPEC,
    ],
  },
];

export const reviewTemplates = [
  {
    title: "Яг зураг дээрхтэй адил",
    body: "Задлахад л чанар нь мэдрэгдсэн. Зочны өрөөнд маань зурган дээрхээсээ ч гоё харагдаж байна. Савлагаа нь хуванцаргүй байсан нь таалагдсан.",
  },
  {
    title: "Хүлээсний үнэ цэнэтэй",
    body: "Амласнаас хоёр хоногийн өмнө ирсэн. Бат бөх, нямбай хийцтэй, анхнаасаа энд байсан юм шиг санагдана.",
  },
  {
    title: "Гоё, бодсоноос арай жижиг",
    body: "Маш гоё эд. Хэмжээг нь сайн хараарай: миний бодсоноос жаахан жижиг байсан ч орон зайндаа яг тохирсон.",
  },
  {
    title: "Хоёр дахь удаагаа авлаа",
    body: "Өөрийнхөө нэгийг сар хэрэглээд найздаа бас авч өгсөн. Харилцагчийн үйлчилгээ асуултад минь нэг цагийн дотор хариулсан.",
  },
];

/** The seeded admin's own orders (only when a Neon Auth user exists). Dates are ISO, ids are assigned by the DB. */
export const myOrders: SeedOrder[] = [
  {
    status: "shipped",
    items: [
      { slug: "merino-crew-sweater", options: "Цайвар шаргал · M", qty: 1 },
      { slug: "dune-stoneware-vase", qty: 1 },
    ],
    events: [
      { status: "paid", at: "2026-12-06T02:14:00Z" },
      { status: "processing", at: "2026-12-06T07:30:00Z", note: "Агуулахад савлагдсан" },
      { status: "shipped", at: "2026-12-07T01:02:00Z", note: "Жолоочид хүлээлгэн өгсөн" },
    ],
  },
  {
    status: "delivered",
    items: [
      { slug: "pleated-linen-table-lamp", qty: 1 },
      { slug: "speckled-mug-set", qty: 1 },
    ],
    events: [
      { status: "paid", at: "2026-11-18T11:41:00Z" },
      { status: "processing", at: "2026-11-19T00:10:00Z" },
      { status: "shipped", at: "2026-11-19T08:45:00Z" },
      { status: "delivered", at: "2026-11-20T05:20:00Z" },
    ],
  },
  {
    status: "delivered",
    items: [{ slug: "waffle-wool-throw", options: "Цөцгий", qty: 1 }],
    events: [
      { status: "paid", at: "2026-10-29T04:02:00Z" },
      { status: "processing", at: "2026-10-29T09:00:00Z" },
      { status: "shipped", at: "2026-10-30T02:30:00Z" },
      { status: "delivered", at: "2026-10-31T07:12:00Z" },
    ],
  },
  {
    status: "refunded",
    items: [{ slug: "everyday-leather-tote", options: "Шар хүрэн", qty: 1 }],
    events: [
      { status: "paid", at: "2026-09-30T01:15:00Z" },
      { status: "processing", at: "2026-09-30T06:00:00Z" },
      { status: "refunded", at: "2026-10-02T03:30:00Z", note: "Хэрэглэгчийн хүсэлтээр хүргэхээс өмнө цуцалсан" },
    ],
  },
];

/** The seeded admin's address (their orders ship here). Fictional. */
export const ownerAddress = { phone: "80000001", city: "Улаанбаатар", district: "Сүхбаатар", khoroo: "1-р хороо", line1: "Энхтайвны өргөн чөлөө, 12-р байр, 34 тоот" };

type LineSpec = [slug: string, qty: number, options?: string];
type OtherOrder = [
  at: string,
  status: Status,
  name: string,
  email: string,
  district: string,
  khoroo: string,
  line1: string,
  lines: LineSpec[],
  opts?: { refundedMnt?: number; shipping?: "standard" | "express"; note?: string },
];

/** Detailed recent orders from other (fictional) customers — admin demo data. */
export const otherOrders: OtherOrder[] = [
  ["2026-12-09T00:12:00Z", "cancelled", "Мөнхзул Б.", "munkhzul.b@example.com", "Хан-Уул", "15-р хороо", "Зайсан, 5-р байр, 21 тоот", [["travertine-dome-lamp", 1]], { note: "Төлбөрийн хугацаа дууссан" }],
  ["2026-12-08T13:40:00Z", "paid", "Тэмүүлэн Г.", "temuulen.g@example.com", "Баянзүрх", "26-р хороо", "13-р хороолол, 41-р байр, 8 тоот", [["cable-knit-cardigan", 1, "Тэмээн хүрэн · M"], ["cashmere-rib-beanie", 1, "Цөцгий"]]],
  ["2026-12-08T06:05:00Z", "processing", "Сарангэрэл Д.", "sarangerel.d@example.com", "Сүхбаатар", "8-р хороо", "Их тойруу, 7-р байр, 56 тоот", [["cove-boucle-lounge-chair", 1]]],
  ["2026-12-07T11:22:00Z", "processing", "Билгүүн Э.", "bilguun.e@example.com", "Чингэлтэй", "4-р хороо", "Бага тойруу, 18-р байр, 3 тоот", [["speckled-mug-set", 2], ["dune-stoneware-vase", 1]], { shipping: "express" }],
  ["2026-12-06T08:48:00Z", "shipped", "Ану Ц.", "anu.ts@example.com", "Баянгол", "3-р хороо", "10-р хороолол, 22-р байр, 64 тоот", [["waffle-wool-throw", 1, "Цөцгий"], ["pleated-linen-table-lamp", 1]]],
  ["2026-12-04T03:30:00Z", "delivered", "Энхжин С.", "enkhjin.s@example.com", "Хан-Уул", "11-р хороо", "Яармаг, 3-р байр, 17 тоот", [["arc-walnut-side-table", 1]]],
  ["2026-11-30T02:02:00Z", "partially_refunded", "Нандин-Эрдэнэ О.", "nandin.o@example.com", "Сонгинохайрхан", "20-р хороо", "Толгойт, 9-р байр, 45 тоот", [["merino-crew-sweater", 2, "Нүүрсэн саарал · S"], ["cashmere-rib-beanie", 1, "Цөцгий"]], { refundedMnt: 145_000 }],
  ["2026-11-27T00:55:00Z", "delivered", "Мөнх-Очир Т.", "munkhochir.t@example.com", "Баянзүрх", "1-р хороо", "Энхтайван, 30-р байр, 12 тоот", [["everyday-leather-tote", 1, "Шар хүрэн"], ["speckled-mug-set", 1]]],
  ["2026-11-24T05:15:00Z", "cancelled", "Солонго Н.", "solongo.n@example.com", "Сүхбаатар", "6-р хороо", "Сөүлийн гудамж, 2-р байр, 9 тоот", [["terra-vase-trio", 1]], { note: "Төлбөрийн хугацаа дууссан" }],
];

/** Names, emails and districts for the generated order history behind the dashboard charts. Fictional. */
export const customers: [name: string, email: string, district: string][] = [
  ["Ариунаа Б.", "ariunaa.b@example.com", "Сүхбаатар"], ["Батбаяр Д.", "batbayar.d@example.com", "Баянзүрх"], ["Гэрэлмаа О.", "gerelmaa.o@example.com", "Хан-Уул"],
  ["Дөлгөөн С.", "dulguun.s@example.com", "Баянгол"], ["Есүй Т.", "yesui.t@example.com", "Чингэлтэй"], ["Жаргал Н.", "jargal.n@example.com", "Сонгинохайрхан"],
  ["Золбоо Э.", "zolboo.e@example.com", "Хан-Уул"], ["Индра Г.", "indra.g@example.com", "Сүхбаатар"], ["Лхагва Ц.", "lkhagva.ts@example.com", "Баянзүрх"],
  ["Мишээл А.", "misheel.a@example.com", "Баянгол"], ["Номин Ж.", "nomin.j@example.com", "Чингэлтэй"], ["Оюунчимэг Р.", "oyunchimeg.r@example.com", "Налайх"],
  ["Пүрэвсүрэн Х.", "purevsuren.kh@example.com", "Хан-Уул"], ["Сэлэнгэ Б.", "selenge.b@example.com", "Сүхбаатар"], ["Тэнгис М.", "tengis.m@example.com", "Баянзүрх"],
  ["Уянга Д.", "uyanga.d@example.com", "Сонгинохайрхан"], ["Хулан П.", "khulan.p@example.com", "Баянгол"], ["Цэлмэг О.", "tselmeg.o@example.com", "Багануур"],
];

/** Review voices in the "Анударь Б." form. */
export const reviewAuthors = ["Анударь Б.", "Даваа Х.", "Сувд Л.", "Жавхлан П.", "Амин-Эрдэнэ Р.", "Мөнхбат Т.", "Пүрэвжав С.", "Гэгээ Х.", "Оргил М.", "Лхамсүрэн В."];
