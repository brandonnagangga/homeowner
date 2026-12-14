import * as React from "react";

export function BrandLogoMark({
  className = "h-10 w-10",
  alt = "Valley View Township",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/valley-view-mark.svg"
      alt={alt}
      className={className}
      decoding="async"
    />
  );
}

export function BrandLogoFull({
  className = "h-28 w-auto",
  alt = "Valley View Township",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/valley-view-logo.svg"
      alt={alt}
      className={className}
      decoding="async"
    />
  );
}
