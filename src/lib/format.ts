export function formatTime(value: string | null): string {
  if (!value) return "TBD";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "TBD";
  }

  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatGeneratedTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatNumber(
  value: number | null,
  decimals = 1
): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return value.toFixed(decimals);
}

export function formatSigned(
  value: number | null,
  decimals = 1
): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  const formatted = Math.abs(value).toFixed(decimals);

  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;

  return formatted;
}

export function formatAmericanOdds(
  value: number | null
): string {
  if (value === null || !Number.isFinite(value)) {
    return "";
  }

  return value > 0 ? `+${value}` : `${value}`;
}