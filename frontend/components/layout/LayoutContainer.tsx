'use client';

import { usePathname } from 'next/navigation';

export default function LayoutContainer({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isFullWidth = pathname.startsWith('/admin');

  return (
    <div
      className={
        isFullWidth
          ? 'flex-1 w-full flex flex-col min-w-0'
          : 'flex-1 w-full max-w-md mx-auto flex flex-col'
      }
    >
      {children}
    </div>
  );
}
