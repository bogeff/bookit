import React from "react";
import type { BookingStatus, BusinessStatus } from "@bookit/types";

type BadgeColor = "gray" | "green" | "yellow" | "red" | "blue" | "orange";

interface BadgeProps {
  color?: BadgeColor;
  children: React.ReactNode;
  className?: string;
}

const colorClasses: Record<BadgeColor, string> = {
  gray:   "bg-gray-100 text-gray-700",
  green:  "bg-green-100 text-green-700",
  yellow: "bg-yellow-100 text-yellow-700",
  red:    "bg-red-100 text-red-700",
  blue:   "bg-blue-100 text-blue-700",
  orange: "bg-orange-100 text-orange-700",
};

export function Badge({ color = "gray", children, className = "" }: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        colorClasses[color],
        className,
      ].join(" ")}
    >
      {children}
    </span>
  );
}

// Convenience: booking status badge
const bookingStatusColor: Record<BookingStatus, BadgeColor> = {
  pending:   "yellow",
  confirmed: "green",
  cancelled: "red",
  no_show:   "orange",
  completed: "blue",
};

const bookingStatusLabel: Record<BookingStatus, string> = {
  pending:   "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  no_show:   "No Show",
  completed: "Completed",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <Badge color={bookingStatusColor[status]}>
      {bookingStatusLabel[status]}
    </Badge>
  );
}

// Convenience: business status badge
const businessStatusColor: Record<BusinessStatus, BadgeColor> = {
  pending:   "yellow",
  approved:  "green",
  suspended: "red",
};

export function BusinessStatusBadge({ status }: { status: BusinessStatus }) {
  return (
    <Badge color={businessStatusColor[status]}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </Badge>
  );
}
