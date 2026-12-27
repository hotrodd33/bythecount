import { loadTemplateDescriptor } from "@/lib/ootp-cards/load";
import { isSafeTemplateId } from "@/lib/ootp-cards/paths";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim() ?? "";
  if (!id || !isSafeTemplateId(id.replace(/\.xml$/i, ""))) {
    return Response.json({ error: "Choose a template." }, { status: 400 });
  }
  const template = loadTemplateDescriptor(id);
  if (!template) {
    return Response.json({ error: "Template not found." }, { status: 404 });
  }
  return Response.json({ template });
}
