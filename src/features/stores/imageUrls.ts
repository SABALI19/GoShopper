export function cloudinaryCardUrl(url: string | undefined, width: number) {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.toLowerCase();
    if (hostname !== "cloudinary.com" && !hostname.endsWith(".cloudinary.com")) return url;
    const uploadMarker = "/upload/";
    const uploadIndex = parsed.pathname.indexOf(uploadMarker);
    if (uploadIndex < 0) return url;
    const optimized = `${parsed.pathname.slice(0, uploadIndex + uploadMarker.length)}c_limit,w_${width},q_auto,f_auto/${parsed.pathname.slice(uploadIndex + uploadMarker.length)}`;
    return `${parsed.origin}${optimized}${parsed.search}${parsed.hash}`;
  } catch {
    return url;
  }
}
