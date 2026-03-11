import axios from "axios";

export async function camaraGetAll(url) {
  const out = [];
  let nextUrl = url;
  while (nextUrl) {
    const { data } = await axios.get(nextUrl, {
      headers: { Accept: "application/json" },
      timeout: 20_000,
    });
    out.push(...(data?.dados || []));
    nextUrl = (data?.links || []).find((link) => link.rel === "next")?.href || null;
  }
  return out;
}
