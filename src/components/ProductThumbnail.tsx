import { useState } from 'react';
import {
  Armchair,
  Coffee,
  Dumbbell,
  Headphones,
  Laptop,
  Package,
  Shirt,
  Watch,
} from 'lucide-react';
import { ProductCategory } from '@/src/types/purchase';

const CATEGORY_ICONS: Record<ProductCategory, typeof Package> = {
  Electronics: Laptop,
  Audio: Headphones,
  Office: Armchair,
  'Home & Kitchen': Coffee,
  Apparel: Shirt,
  Accessories: Watch,
  Fitness: Dumbbell,
  Other: Package,
};

interface ProductThumbnailProps {
  src?: string;
  alt: string;
  category: ProductCategory;
  className?: string;
  iconClassName?: string;
}

export function ProductThumbnail({
  src,
  alt,
  category,
  className = 'w-11 h-11 rounded-lg',
  iconClassName = 'w-5 h-5',
}: ProductThumbnailProps) {
  const [failed, setFailed] = useState(false);
  const Icon = CATEGORY_ICONS[category] ?? Package;

  if (!src || failed) {
    return (
      <div
        className={`${className} bg-[#F2F0F7] text-[#6336E5]/70 flex items-center justify-center shrink-0 border border-[#E6E4EC]`}
        aria-label={alt}
      >
        <Icon className={iconClassName} />
      </div>
    );
  }

  return (
    <div className={`${className} overflow-hidden bg-[#ECEEF2] shrink-0 border border-[#E6E4EC]`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
}
