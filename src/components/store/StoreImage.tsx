import React, { useState, useEffect } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { resolveStoreImageUrl } from '../../utils/storeSheets';

interface StoreImageProps {
  src?: string;
  alt: string;
  aspectClass?: string;
  className?: string;
  fitMode?: 'cover' | 'contain';
}

export const StoreImage: React.FC<StoreImageProps> = ({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  className,
  fitMode = 'cover',
}) => {
  const resolved = resolveStoreImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const imgClass =
    className ||
    (fitMode === 'contain'
      ? 'w-full h-full object-contain p-2 transition-transform duration-300'
      : 'w-full h-full object-cover');

  const wrapperBg = fitMode === 'contain' ? 'bg-white' : 'bg-slate-100';

  return (
    <div className={`relative overflow-hidden ${wrapperBg} ${aspectClass}`}>
      {!failed && resolved ? (
        <img
          src={resolved}
          alt={alt}
          width={800}
          height={600}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className={imgClass}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-slate-400">
          <ImageIcon className="w-8 h-8" />
        </div>
      )}
    </div>
  );
};
