import Image from "next/image";
import { cn } from "./ui";

/**
 * EPR's logo: the map of Rwanda, the cross and the church's name. The dark-mode copy has the
 * black lettering turned light; the right one shows through the `dark` class on <html>.
 */
export function Logo({ alt, className }: { alt: string; className?: string }) {
  const size = { width: 937, height: 266 };
  return (
    <span className={cn("block", className)}>
      <Image src="/epr/logo.png" alt={alt} {...size} sizes="240px" priority className="h-full w-auto dark:hidden" />
      <Image src="/epr/logo-dark.png" alt={alt} {...size} sizes="240px" priority className="hidden h-full w-auto dark:block" />
    </span>
  );
}
