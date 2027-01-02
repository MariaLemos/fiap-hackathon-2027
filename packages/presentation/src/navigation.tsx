'use client';
import type { NavigationLinkTone } from '@hackathon/ui';
import { createContext, useContext, type ComponentType, type PropsWithChildren, type ReactNode } from 'react';

export type AppRoute = '/adulto/recompensas' | '/adulto/grupos' | '/adulto/semana' | '/adulto/tarefas' | '/convite' | '/adulto/responsaveis' | '/entrar' | '/cadastro' | '/adulto/familia' | '/parear' | `/adulto/pareamento/${string}` | '/' | '/adulto' | '/crianca' | '/crianca/agenda' | '/crianca/recompensas' | '/adulto/configuracoes' | `/crianca/tarefas/${string}`;
export const validTaskId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
export const routes = {
  home: '/' as const, adult: '/adulto' as const, child: '/crianca' as const,
  guardianRewards: '/adulto/recompensas' as const, groups: '/adulto/grupos' as const, tasks: '/adulto/tarefas' as const, week: '/adulto/semana' as const,
  invite: '/convite' as const, guardianCoordination: '/adulto/responsaveis' as const,
  login: '/entrar' as const, signup: '/cadastro' as const, family: '/adulto/familia' as const, pair: '/parear' as const,
  pairing: (childId: string): AppRoute => {
    if (!validTaskId(childId)) throw new Error('Identificador inválido');
    return `/adulto/pareamento/${encodeURIComponent(childId)}`;
  },
  agenda: '/crianca/agenda' as const, rewards: '/crianca/recompensas' as const, settings: '/adulto/configuracoes' as const,
  task: (id: string): AppRoute => {
    if (!validTaskId(id)) throw new Error('Identificador inválido');
    return `/crianca/tarefas/${encodeURIComponent(id)}`;
  },
};
export type RouteLinkProps = PropsWithChildren<{ to: AppRoute; label: string; tone?: NavigationLinkTone; testID?: string }>;
export interface AppNavigation {
  push: (route: AppRoute) => void;
  replace: (route: AppRoute) => void;
  back: () => void;
  /** Pop only a verified quick-editor origin; generic/deep-link entries use the known route. */
  returnToWeek?: (fromWeekly?:boolean) => void;
  Link: ComponentType<RouteLinkProps>;
  logo: ReactNode;
  compactLogo?:ReactNode;
}
export function returnToWeeklyPanel(navigation:AppNavigation,fromWeekly=false):void {
 if(navigation.returnToWeek)navigation.returnToWeek(fromWeekly);
 else navigation.replace(routes.week);
}
const NavigationContext = createContext<AppNavigation | null>(null);
export function NavigationProvider({ children, navigation }: PropsWithChildren<{ navigation: AppNavigation }>) {
  return <NavigationContext.Provider value={navigation}>{children}</NavigationContext.Provider>;
}
export function useAppNavigation(): AppNavigation {
  const navigation = useContext(NavigationContext);
  if (!navigation) throw new Error('NavigationProvider ausente');
  return navigation;
}
