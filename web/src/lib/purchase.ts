export function oliveYoungPurchaseUrl(product: { brand: string; name: string; purchase_url?: string }): string {
  const fallback = "https://www.oliveyoung.co.kr/store/search/getSearchMain.do?query=" + encodeURIComponent(product.brand + " " + product.name);
  try {
    const url = new URL(product.purchase_url ?? "");
    if (url.protocol === "https:" && url.hostname === "www.oliveyoung.co.kr" &&
        (url.pathname === "/store/goods/getGoodsDetail.do" || url.pathname === "/store/search/getSearchMain.do")) return url.href;
  } catch { /* Older saved products have no purchase URL. */ }
  return fallback;
}
