// Feature: current brand. The Hub can hold many brands (for example getSoorted from Figma
// and Qontext from a website). The brand you work on is kept in a cookie. Without the
// cookie, the latest brand is used.
import { cookies } from "next/headers";
import { latestBrand, type BrandRow } from "./db/brand";

export const BRAND_COOKIE = "mise_brand";

export async function currentBrand(): Promise<BrandRow | null> {
  const id = (await cookies()).get(BRAND_COOKIE)?.value;
  if (id) {
    const b = await latestBrand(id);
    if (b) return b;
  }
  return latestBrand();
}

export async function setCurrentBrand(brandId: string) {
  (await cookies()).set(BRAND_COOKIE, brandId, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 90 });
}
