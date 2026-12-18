import { getUploadAuthParams } from "@imagekit/next/server";
import { getUser } from "@/lib/auth/server";
import { imagekitEnv } from "@/lib/env";

// Signs one browser -> ImageKit upload (each token works once). Admin only: the params let anyone upload to the account.
export async function GET() {
  const user = await getUser();
  if (user?.role !== "admin") return Response.json({ error: "Зөвхөн админ байршуулна." }, { status: 403 });
  const keys = imagekitEnv();
  if (!keys) return Response.json({ error: "ImageKit тохируулаагүй байна (.env.local)." }, { status: 503 });
  return Response.json(getUploadAuthParams(keys), { headers: { "Cache-Control": "no-store" } });
}
