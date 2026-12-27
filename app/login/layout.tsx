import { appPanel } from "@/lib/apps";

// El login es parte del panel: desde acá también se puede instalar la app del personal
export const generateMetadata = appPanel;

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
