import React from "react";

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-14 w-14 text-base" };

function initials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase() ?? "")
    .join("");
}

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={[
          "rounded-full object-cover",
          sizeClasses[size],
          className,
        ].join(" ")}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={[
        "flex items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700",
        sizeClasses[size],
        className,
      ].join(" ")}
    >
      {initials(name)}
    </div>
  );
}
