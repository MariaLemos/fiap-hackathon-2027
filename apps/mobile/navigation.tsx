import { Link, useRouter, type Href } from 'expo-router';
import { Image, Pressable } from 'react-native';
import { NavigationProvider, type RouteLinkProps } from '@hackathon/presentation';
import type { PropsWithChildren } from 'react';

function RouteLink({ to, label, children }: RouteLinkProps) {
  return <Link href={to as Href} asChild>
    <Pressable accessible accessibilityRole="link" accessibilityLabel={label} testID={`route-${to === '/' ? 'home' : to.slice(1).replaceAll('/', '-')}`} style={({ pressed }) => ({
      minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16, borderWidth: 2,
      borderColor: '#5040B0', backgroundColor: '#FFFFFF', opacity: pressed ? 0.8 : 1,
    })}>{children}</Pressable>
  </Link>;
}
export function MobileNavigation({ children }: PropsWithChildren) {
  const router = useRouter();
  return <NavigationProvider navigation={{
    push: route => router.push(route as Href), replace: route => router.replace(route as Href),
    back: () => { if (router.canGoBack()) router.back(); },
    Link: RouteLink,
    logo: <Image source={require('./assets/branding/logo.png')} accessibilityLabel="CresceDia" accessible
      style={{ width: 178, height: 56 }} resizeMode="contain" />,
  }}>{children}</NavigationProvider>;
}
