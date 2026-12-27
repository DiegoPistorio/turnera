import { Marca } from "@/components/Marca";
import { FormLogin } from "./FormLogin";

export default function LoginPage() {
  return <FormLogin marca={<Marca grande />} />;
}
