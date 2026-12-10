import { redirect } from "next/navigation";

// A raiz leva para o Início; quem não entrou é mandado para /entrar.
export default function Home() {
  redirect("/inicio");
}
