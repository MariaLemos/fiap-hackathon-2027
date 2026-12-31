'use client';
import { BrandText, Feedback, ScreenFrame, RoutineText, brand, Surface, AccessPanel, HomeFrame, HomeAreas, HomeAreaCard, HomeActionContent } from '@hackathon/ui';
import type { PropsWithChildren } from 'react';
import { routes, useAppNavigation, type AppRoute } from './navigation';
import { useFamilyAccess } from './family-access-provider';
import { GuidedTaskScreen } from './guided-task-screen';
import { MyDayRoutine } from './routine-screens';
import { FamilyAccessScreen } from './family-access-screens';
function NavLink({ to, label }: { to: AppRoute; label: string }) {
  const { Link } = useAppNavigation();
  return <Link to={to} label={label} tone="section-action"><RoutineText center bold color={brand.primary}>{label}</RoutineText></Link>;
}
function Shell({ children }: PropsWithChildren) {
  const { logo } = useAppNavigation();
  return <ScreenFrame logo={logo}>{children}</ScreenFrame>;
}
export function HomeScreen() {
  const { logo, Link } = useAppNavigation();
  return <HomeFrame logo={logo}>
    <HomeAreas>
      <HomeAreaCard area="guardian" title="Para responsáveis" description="Organize a rotina e acompanhe o crescimento das crianças."
        action={<Link to={routes.login} label="Sou responsável" tone="home"><HomeActionContent label="Sou responsável"/></Link>}/>
      <HomeAreaCard area="child" title="Para crianças" description="Entre no seu perfil com um código de acesso do responsável."
        action={<Link to={routes.pair} label="Sou criança" tone="home"><HomeActionContent label="Sou criança"/></Link>}/>
    </HomeAreas>
  </HomeFrame>;
}
export function AdultScreen() { return <FamilyAccessScreen />; }
export function ChildScreen() {
 const {state}=useFamilyAccess();
 if(state.status!=='ready'||state.context.kind!=='child')return null;
 return <MyDayRoutine key={state.context.profile.id+':'+state.context.family.id} profileId={state.context.profile.id} familyId={state.context.family.id} displayName={state.context.profile.displayName}/>;
}
export function TaskDetailsScreen({id}:{id:unknown}){return <GuidedTaskScreen id={id}/>;}
export function SectionScreen({ section }: { section: 'agenda' | 'rewards' | 'settings' }) {
  const titles = { agenda: 'Agenda escolar', rewards: 'Recompensas', settings: 'Configurações' };
  return <Shell><AccessPanel wide={section==='settings'}><BrandText title>{titles[section]}</BrandText>{section==='settings'?<Surface><NavLink to={routes.guardianCoordination} label="Gerenciar responsáveis" /><NavLink to={routes.tasks} label="Gerenciar tarefas" /><NavLink to={routes.invite} label="Aceitar convite" /></Surface>:<Feedback state="empty" />}
    <NavLink to={section === 'settings' ? routes.family : routes.child} label="Voltar à área principal" />
  </AccessPanel></Shell>;
}
