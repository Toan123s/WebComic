import { useState } from 'react'
import { resolveMediaUrl } from '../../utils/media'

export function CoverImage({
  src,
  fallbackSrc,
  onSourceError,
  title,
  className = '',
  loading = 'lazy',
}: {
  src: string | null | undefined
  fallbackSrc?: string | null
  onSourceError?: (src: string) => void
  title: string
  className?: string
  loading?: 'eager' | 'lazy'
}) {
  const [failedSources, setFailedSources] = useState<string[]>([])
  const urls = [...new Set([resolveMediaUrl(src), resolveMediaUrl(fallbackSrc)]
    .filter((url): url is string => url !== null))]
  const url = urls.find((candidate) => !failedSources.includes(candidate))

  return (
    <div className={`cover-image ${className}`} aria-label={title}>
      {url ? (
        <img
          alt={title}
          loading={loading}
          onError={() => {
            setFailedSources((current) => (
              current.includes(url) ? current : [...current, url]
            ))
            onSourceError?.(url)
          }}
          src={url}
        />
      ) : (
        <span aria-hidden="true">{title.trim().slice(0, 1).toUpperCase() || 'C'}</span>
      )}
    </div>
  )
}
