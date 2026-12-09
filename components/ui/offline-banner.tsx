import { cn } from "@/lib/utils";
import { Icon } from "./icon";

/** Faixa "Sem sinal": diz o que está garantido, não bloqueia a tela. */
export function OfflineBanner({ children, className }: { children?: string; className?: string }) {
  return (
    <div className={cn("ml-offline", className)} role="status">
      <Icon name="wifioff" size={28} />
      <span>{children ?? "Sem sinal — suas marcações estão guardadas e serão enviadas"}</span>
    </div>
  );
}
