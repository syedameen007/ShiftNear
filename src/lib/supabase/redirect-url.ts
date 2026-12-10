export function getEmailAuthRedirectUrl(requestOrigin: string, configuredSiteUrl?: string | null) {
  const origin = configuredSiteUrl?.trim() || requestOrigin;
  return new URL("/auth/callback", origin).toString();
}
