'use client';
import Link from 'next/link';
import type { RouteLinkProps } from '@hackathon/presentation';

export function RouteLink({ to, label, children, tone }: RouteLinkProps) {
  return <Link href={to} aria-label={label} className={tone==='home'?'route-link home-action':tone==='section-action'?'route-link section-action':tone?'route-link routine-shortcut routine-shortcut-'+tone:'route-link'}>{children}</Link>;
}
