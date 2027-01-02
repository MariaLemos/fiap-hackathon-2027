'use client';
import type { PropsWithChildren } from 'react';
import { routes,useAppNavigation } from './navigation';
import { useFamilyAccess } from './access-scope/access-context';
import { accessDestination } from './access-scope/access-destination';

/** Logo links use the verified role's home, without signing out or changing identity. */
export function BrandHomeLink({children}:PropsWithChildren){
 const {Link}=useAppNavigation(),{state}=useFamilyAccess();
 const to=state.status==='ready'?accessDestination('home',state.context)??routes.home:routes.home;
 return <Link to={to} label="CresceDia, voltar à tela inicial" tone="logo" testID="brand-home-link">{children}</Link>;
}
