import { proxyToBackend } from "@/lib/backend";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return proxyToBackend("/api/get/page", { searchParams });
}
