import { httpRequest } from '@/api/http';
import type { HealthResponse } from '@/api/types';

export function checkHealth(): Promise<HealthResponse> {
  return httpRequest<HealthResponse>('/health', {
    method: 'GET',
    rootPath: true,
    skipAuth: true,
  });
}
