import { useEffect, useState } from 'react'
import { apiClient } from '../../services/api/apiClient'

type ImageState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; url: string }

const creatorImagePath = /^\/api\/chapter-(?:revision-)?pages\/[1-9]\d*\/image$/

export function CreatorPageImage({ src, alt }: { src: string; alt: string }) {
  if (!creatorImagePath.test(src)) {
    return (
      <div
        aria-label={`${alt}: đường dẫn ảnh không hợp lệ`}
        className="creator-page-card__image-placeholder"
        role="img"
      >
        Đường dẫn ảnh không hợp lệ
      </div>
    )
  }

  return <LoadedCreatorPageImage alt={alt} key={src} src={src} />
}

function LoadedCreatorPageImage({ src, alt }: { src: string; alt: string }) {
  const [image, setImage] = useState<ImageState>({ status: 'loading' })

  useEffect(() => {
    let active = true
    let objectUrl: string | null = null

    apiClient.get<Blob>(src, { responseType: 'blob' })
      .then(({ data }) => {
        objectUrl = URL.createObjectURL(data)
        if (active) {
          setImage({ status: 'loaded', url: objectUrl })
        } else {
          URL.revokeObjectURL(objectUrl)
        }
      })
      .catch(() => {
        if (active) setImage({ status: 'error' })
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [src])

  if (image.status === 'loaded') {
    return (
      <img
        alt={alt}
        onError={() => setImage({ status: 'error' })}
        src={image.url}
      />
    )
  }

  return (
    <div
      aria-label={image.status === 'error' ? `${alt}: không tải được ảnh` : undefined}
      className="creator-page-card__image-placeholder"
      role={image.status === 'error' ? 'img' : 'status'}
    >
      {image.status === 'error' ? 'Không tải được ảnh' : 'Đang tải ảnh...'}
    </div>
  )
}
