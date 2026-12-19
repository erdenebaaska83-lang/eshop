"use server";

import { updateTag } from "next/cache";
import { auth, requireUser } from "@/lib/auth/server";
import { deleteUserData } from "@/server/account";
import { rateLimit } from "@/server/ops";
import { ReviewError, saveReview } from "@/server/reviews";

/** Write or edit a review. Errors come back as Mongolian text for a toast. */
export async function submitReview(input: { productId: number; rating: number; title: string; body: string }): Promise<{ error?: string }> {
  const user = await requireUser();
  if (!(await rateLimit(`review:${user.id}`, 20, 3600))) return { error: "Хэт олон оролдлого. Түр хүлээгээд дахин оролдоно уу." };
  try {
    const { productId } = await saveReview(user, input);
    updateTag("products");
    updateTag(`reviews:${productId}`);
    return {};
  } catch (e) {
    if (e instanceof ReviewError) return { error: e.message };
    throw e;
  }
}

/** Permanently deletes the signed-in shopper's account (see deleteUserData for what is kept). */
export async function deleteAccount(): Promise<{ error?: string }> {
  const user = await requireUser();
  await auth.signOut(); // clears this browser's session cookies while the session still exists
  await deleteUserData(user.id);
  updateTag("products"); // ratings may have changed
  return {};
}
