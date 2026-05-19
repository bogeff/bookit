// Generate a URL-safe slug from a business name, optionally with a uniqueness suffix.
// Lowercases, strips non-alphanumeric, collapses whitespace+dashes, trims leading/
// trailing dashes, then caps at maxLen.
export function slugify(input: string, maxLen = 60): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
}

// Generate a unique business slug by appending a base36 timestamp suffix.
// Suffix collisions are practically impossible at human registration rates.
export function generateBusinessSlug(businessName: string): string {
  return `${slugify(businessName)}-${Date.now().toString(36)}`;
}
