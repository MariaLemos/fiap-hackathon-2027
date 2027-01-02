import { Link, type Href } from 'expo-router';
import { Pressable } from 'react-native';
import { type RouteLinkProps } from '@hackathon/presentation';
import { useState } from 'react';
import { navigationLinkStyle } from '@hackathon/ui';

export function RouteLink({ to, label, children, tone }: RouteLinkProps) {
  const [pressed,setPressed]=useState(false);
  // Expo Router's asChild Slot merges style objects by spreading them.
  // A Pressable style callback is discarded during that merge.
  return <Link href={to as Href} asChild>
    <Pressable accessible accessibilityRole="link" accessibilityLabel={label} testID={tone==='logo'?'brand-home-link':`route-${to === '/' ? 'home' : to.slice(1).replaceAll('/', '-')}`} onPressIn={()=>setPressed(true)} onPressOut={()=>setPressed(false)} style={{
      ...navigationLinkStyle(tone,'native'),
      ...(tone==='home'||tone==='section-action'||tone==='logo'?{alignItems:'center' as const,justifyContent:'center' as const}:{}),
      opacity: pressed ? 0.8 : 1,
    }}>{children}</Pressable>
  </Link>;
}
