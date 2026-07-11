const configuredOrigin = process.env.EXPO_PUBLIC_API_URL?.trim();

export const hasApiConfiguration = Boolean(configuredOrigin);

export class ApiConfigurationError extends Error {
  constructor() {
    super('EXPO_PUBLIC_API_URL is not configured. Add the deployed SupaShop origin to mobile/.env.');
    this.name = 'ApiConfigurationError';
  }
}
export function getApiOrigin(): string {
  if (!configuredOrigin) throw new ApiConfigurationError();
  return configuredOrigin.replace(/\/+$/, '').replace(/\/api$/, '');
}

export function getApiBaseUrl(): string {
  return `${getApiOrigin()}/api`;
}

export function getWebAssetUrl(path: string): string {
  const safePath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiOrigin()}${safePath}`;
}
