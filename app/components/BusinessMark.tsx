import Image from "next/image";
import type { Business } from "../../lib/businesses";
import { cn } from "./ui/primitives";

/** The business logo, or its initial on the accent colour. */
export default function BusinessMark({
  business,
  size = "md",
}: {
  business: Pick<Business, "name" | "logoDataUrls" | "accentColor">;
  size?: "sm" | "md" | "lg";
}) {
  const logo = business.logoDataUrls[0];
  const box =
    size === "sm"
      ? "h-6 w-6 text-10"
      : size === "lg"
        ? "h-12 w-12 rounded-xl! text-lg"
        : "h-8 w-8 text-xs";
  return logo ? (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-0.5",
        box,
      )}
    >
      <Image
        src={logo}
        alt=""
        width={48}
        height={48}
        unoptimized
        className="h-full w-full object-contain"
      />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-md font-semibold text-white",
        box,
      )}
      style={{ backgroundColor: business.accentColor }}
    >
      {(business.name.trim()[0] ?? "B").toUpperCase()}
    </span>
  );
}

