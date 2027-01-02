'use client';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { NavigationProvider,routes,BrandHomeLink } from '@hackathon/presentation';
import type { PropsWithChildren } from 'react';
import { RouteLink } from './route-link';

export function WebNavigation({ children }: PropsWithChildren) {
  const router = useRouter();
  return <NavigationProvider navigation={{
    push: route => router.push(route), replace: route => router.replace(route), back: () => router.back(),
    returnToWeek: fromWeekly => { if(fromWeekly)router.back();else router.replace(routes.week); },
    Link: RouteLink,
    compactLogo: <BrandHomeLink><Image src="/branding/logo.svg" alt="CresceDia" width={148} height={32} priority style={{objectFit:"contain"}} /></BrandHomeLink>,
    logo: <BrandHomeLink><Image src="/branding/logo.svg" alt="CresceDia" width={178} height={56} priority style={{ objectFit: 'contain' }} /></BrandHomeLink>,
  }}>{children}</NavigationProvider>;
}
