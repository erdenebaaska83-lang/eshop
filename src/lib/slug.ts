// URL slugs and tags from Mongolian (Cyrillic) or Latin text: "Ноолууран малгай" -> "nooluuran-malgai".
// Transliteration is a simple Mongolian Cyrillic -> Latin table (close to the common MNS 5217 style); slugs only need
// to be readable and stable, the admin can always edit them.

const MN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "ye", ё: "yo", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m",
  н: "n", о: "o", ө: "u", п: "p", р: "r", с: "s", т: "t", у: "u", ү: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh",
  щ: "sh", ъ: "", ы: "y", ь: "i", э: "e", ю: "yu", я: "ya",
};

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[а-яёөү]/g, (c) => MN[c] ?? "")
    .normalize("NFKD")
    .toLowerCase() // NFKD can produce capitals ("№" -> "No")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 200)
    .replace(/-$/, "");
