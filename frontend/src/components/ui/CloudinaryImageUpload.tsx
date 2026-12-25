import { useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, Upload } from 'lucide-react';
import { env } from '@/lib/env';

const MAX_IMAGE_SIZE_BYTES = 8 * 1024 * 1024;

async function uploadImage(file: File): Promise<string> {
  if (!env.cloudinaryCloudName || !env.cloudinaryUploadPreset) {
    throw new Error('Cloudinary upload is not configured.');
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('Choose an image file.');
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('Image files must be 8 MB or smaller.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', env.cloudinaryUploadPreset);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloudName)}/image/upload`,
    { method: 'POST', body: formData },
  );

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new Error('Cloudinary returned an invalid response.');
  }

  if (!response.ok) {
    const message =
      typeof result === 'object' &&
      result !== null &&
      'error' in result &&
      typeof result.error === 'object' &&
      result.error !== null &&
      'message' in result.error &&
      typeof result.error.message === 'string'
        ? result.error.message
        : `Image upload failed (${response.status}).`;
    throw new Error(message);
  }

  const secureUrl =
    typeof result === 'object' &&
    result !== null &&
    'secure_url' in result &&
    typeof result.secure_url === 'string'
      ? result.secure_url
      : null;
  if (!secureUrl || new URL(secureUrl).protocol !== 'https:') {
    throw new Error('Cloudinary did not return a secure image URL.');
  }
  return secureUrl;
}

export function CloudinaryImageUpload({
  label,
  onUpload,
}: {
  label: string;
  onUpload: (url: string) => void;
}) {
  const { t } = useTranslation();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = Boolean(env.cloudinaryCloudName && env.cloudinaryUploadPreset);

  const handleChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    setUploading(true);
    try {
      onUpload(await uploadImage(file));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : t('common.imageUploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-2">
      <label
        className={`inline-flex cursor-pointer items-center gap-2 rounded-btn border border-olive/20 px-3 py-2 text-xs font-semibold text-olive ${
          !configured || uploading ? 'cursor-not-allowed opacity-60' : 'hover:bg-cream'
        }`}
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} />
        ) : (
          <Upload className="h-4 w-4" strokeWidth={1.75} />
        )}
        <span>{label}</span>
        <input
          type="file"
          accept="image/*"
          disabled={!configured || uploading}
          onChange={(event) => void handleChange(event)}
          className="sr-only"
        />
      </label>
      {!configured && (
        <p className="mt-1 text-xs text-charcoal/60">{t('common.imageUploadSetup')}</p>
      )}
      {error && <p className="mt-1 text-xs text-terracotta">{error}</p>}
    </div>
  );
}
