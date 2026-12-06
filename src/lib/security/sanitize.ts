export function sanitizePlainText(input: string, maxLength = 2000): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLength);
}

export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return "Hidden";
  const cleaned = phone.replace(/\s+/g, "");
  if (cleaned.length <= 4) return "••••";
  return `${cleaned.slice(0, 3)}••••${cleaned.slice(-2)}`;
}
