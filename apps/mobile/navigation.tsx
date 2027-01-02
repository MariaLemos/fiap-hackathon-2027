import { useRouter, type Href } from 'expo-router';
import { Image } from 'react-native';
import { NavigationProvider,routes,BrandHomeLink } from '@hackathon/presentation';
import type { PropsWithChildren } from 'react';
import { RouteLink } from './route-link';

export function MobileNavigation({ children }: PropsWithChildren) {
  const router = useRouter();
  return <NavigationProvider navigation={{
    push: route => router.push(route as Href), replace: route => router.replace(route as Href),
    back: () => { if (router.canGoBack()) router.back(); },
    returnToWeek: () => router.dismissTo(routes.week as Href),
    Link: RouteLink,
    compactLogo: <BrandHomeLink><Image source={require('./assets/branding/logo.png')} accessible={false} style={{width:148,height:32}} resizeMode="contain" /></BrandHomeLink>,
    logo: <BrandHomeLink><Image source={require('./assets/branding/logo.png')} accessible={false}
      style={{ width: 178, height: 56 }} resizeMode="contain" /></BrandHomeLink>,
  }}>{children}</NavigationProvider>;
}
