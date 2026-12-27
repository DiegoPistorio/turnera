import { manifiesto } from "@/lib/manifiesto";

export const dynamic = "force-dynamic";

export function GET() {
  return manifiesto("cliente");
}
