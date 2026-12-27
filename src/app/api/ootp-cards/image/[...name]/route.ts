import { readFile } from "node:fs/promises";
import { contentTypeForOotpImage, resolveOotpImage } from "@/lib/ootp-cards/images";

function requestedName(parts: string[]): string | null {
  if (parts.length === 0) return null;
  const decoded = parts.map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  if (decoded.some((part) => !part || part.includes("\0") || part === "." || part === "..")) return null;
  return decoded.join("/");
}

export async function GET(_request: Request, context: { params: Promise<{ name: string[] }> }) {
  const { name } = await context.params;
  const requested = requestedName(name);
  if (!requested) {
    return Response.json({ error: "Invalid image name." }, { status: 400 });
  }
  const absolute = resolveOotpImage(requested);
  if (!absolute) {
    return Response.json({ error: "Image not found." }, { status: 404 });
  }
  const contentType = contentTypeForOotpImage(absolute);
  if (!contentType) {
    return Response.json({ error: "Image not found." }, { status: 404 });
  }
  const bytes = await readFile(/* turbopackIgnore: true */ absolute);
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
