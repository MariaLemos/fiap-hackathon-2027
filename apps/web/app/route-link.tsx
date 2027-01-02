'use client';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { brand,navigationLinkStyle,navigationLinkTextColor } from '@hackathon/ui';
import type { RouteLinkProps } from '@hackathon/presentation';

export function RouteLink({ to, label, children, tone }: RouteLinkProps) {
  const {paddingHorizontal,paddingVertical,...surface}=navigationLinkStyle(tone,'web');
  const style:CSSProperties & {'--route-focus-color':string}={...surface,padding:`${paddingVertical}px ${paddingHorizontal}px`,borderStyle:'solid',color:navigationLinkTextColor(tone),textDecorationColor:brand.ink,'--route-focus-color':brand.primary};
  return <Link href={to} aria-label={label} data-testid={tone==='logo'?'brand-home-link':undefined} style={style} className={tone==='logo'?'route-link brand-home-link':tone==='home'?'route-link home-action':tone==='section-action'?'route-link section-action':tone?'route-link routine-shortcut routine-shortcut-'+tone:'route-link'}>{children}</Link>;
}
