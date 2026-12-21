export type FeatureBlock = 's13a' | 's13b' | 's13c' | 's13d';

const ALL_FEATURES: readonly FeatureBlock[] = ['s13a', 's13b', 's13c', 's13d'];

function parseCsvList(raw: string | undefined, fallback: string): string[] {
  const value = (raw ?? fallback).trim();
  if (!value) return [];
  return value
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

const rawApiUrl = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000')
  .trim()
  .replace(/\/+$/, '');
const useMocks = (import.meta.env.VITE_USE_MOCKS ?? 'true').trim().toLowerCase() === 'true';
const mockModulesRaw = parseCsvList(import.meta.env.VITE_MOCK_MODULES, 'all');
const featuresRaw = parseCsvList(import.meta.env.VITE_FEATURES, 's13a,s13b,s13c,s13d');

export const env = {
  apiUrl: rawApiUrl,
  apiBaseUrl: `${rawApiUrl}/api/v1`,
  useMocks,
  mockModules: mockModulesRaw,
  features: featuresRaw.filter((f): f is FeatureBlock => ALL_FEATURES.includes(f as FeatureBlock)),
  cloudinaryCloudName: (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? '').trim(),
  cloudinaryUploadPreset: (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? '').trim(),
} as const;

export function hasFeature(block: FeatureBlock): boolean {
  return env.features.includes(block);
}

export function isModuleMocked(moduleName: string): boolean {
  if (!env.useMocks) return false;
  if (env.mockModules.includes('all')) return true;
  return env.mockModules.includes(moduleName.trim().toLowerCase());
}
