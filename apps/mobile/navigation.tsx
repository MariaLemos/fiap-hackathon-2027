import { Link, useRouter, type Href } from 'expo-router';
import { Image, Pressable } from 'react-native';
import { NavigationProvider, type RouteLinkProps } from '@hackathon/presentation';
import { useState, type PropsWithChildren } from 'react';

function RouteLink({ to, label, children, tone }: RouteLinkProps) {
  const [pressed,setPressed]=useState(false);
  // Expo Router's asChild Slot merges style objects by spreading them.
  // A Pressable style callback is discarded during that merge.
  return <Link href={to as Href} asChild>
    <Pressable accessible accessibilityRole="link" accessibilityLabel={label} testID={`route-${to === '/' ? 'home' : to.slice(1).replaceAll('/', '-')}`} onPressIn={()=>setPressed(true)} onPressOut={()=>setPressed(false)} style={{
      minHeight: 48, paddingHorizontal: tone?12:16, paddingVertical: tone?12:10, borderRadius: 16, borderWidth: tone==='section-action'?1:tone?0:2,
      ...(tone==='home'||tone==='section-action'?{alignItems:'center' as const,justifyContent:'center' as const}:{}),
      borderColor: '#5040B0', backgroundColor: tone==='home'?'#5040B0':tone==='agenda'?'#E8F6F0':tone==='rewards'?'#FFF3D8':tone==='section-action'?'#F4F0FF':'#FFFFFF', opacity: pressed ? 0.8 : 1,
    }}>{children}</Pressable>
  </Link>;
}
export function MobileNavigation({ children }: PropsWithChildren) {
  const router = useRouter();
  return <NavigationProvider navigation={{
    push: route => router.push(route as Href), replace: route => router.replace(route as Href),
    back: () => { if (router.canGoBack()) router.back(); },
    Link: RouteLink,
    compactLogo: <Image source={require('./assets/branding/logo.png')} accessibilityLabel="CresceDia" accessible style={{width:148,height:32}} resizeMode="contain" />,
    logo: <Image source={require('./assets/branding/logo.png')} accessibilityLabel="CresceDia" accessible
      style={{ width: 178, height: 56 }} resizeMode="contain" />,
  }}>{children}</NavigationProvider>;
}
