'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { NavigationProvider, type RouteLinkProps } from '@hackathon/presentation';
import type { PropsWithChildren } from 'react';

function RouteLink({ to, label, children, tone }: RouteLinkProps) {
  return <Link href={to} aria-label={label} className={tone==='home'?'route-link home-action':tone==='section-action'?'route-link section-action':tone?'route-link routine-shortcut routine-shortcut-'+tone:'route-link'}>{children}</Link>;
}
export function WebNavigation({ children }: PropsWithChildren) {
  const router = useRouter();
  return <NavigationProvider navigation={{
    push: route => router.push(route), replace: route => router.replace(route), back: () => router.back(),
    Link: RouteLink,
    compactLogo: <Image src="/branding/logo.svg" alt="CresceDia" width={148} height={32} priority style={{objectFit:"contain"}} />,
    logo: <Image src="/branding/logo.svg" alt="CresceDia" width={178} height={56} priority style={{ objectFit: 'contain' }} />,
  }}>{children}</NavigationProvider>;
}
