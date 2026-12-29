'use client';
import { BrandText, Surface, Feedback, Grid, GridItem, ScreenFrame } from '@hackathon/ui';
import type { PropsWithChildren } from 'react';
import { routes, useAppNavigation, type AppRoute } from './navigation';
import { useFamilyAccess } from './family-access-provider';
import { GuidedTaskScreen } from './guided-task-screen';
import { MyDayRoutine } from './routine-screens';
import { FamilyAccessScreen } from './family-access-screens';
function NavLink({ to, label }: { to: AppRoute; label: string }) {
  const { Link } = useAppNavigation();
  return <Link to={to} label={label}><BrandText>{label}</BrandText></Link>;
}
function Shell({ children }: PropsWithChildren) {
  const { logo } = useAppNavigation();
  return <ScreenFrame logo={logo}>{children}</ScreenFrame>;
}
export function HomeScreen() {
  return <Shell>
    <BrandText title>Pequenos passos, grandes conquistas</BrandText>
    <BrandText>Uma rotina mais leve para crescer em família.</BrandText>
    <Grid>
      <GridItem><Surface tone="support"><BrandText title>Para responsáveis</BrandText>
        <BrandText>Organize a rotina e acompanhe o crescimento das crianças.</BrandText>
        <NavLink to={routes.login} label="Área dos responsáveis" />
      </Surface></GridItem>
      <GridItem><Surface tone="reward"><BrandText title>Para crianças</BrandText>
        <BrandText>Entre no seu perfil com um código de acesso do responsável.</BrandText>
        <NavLink to={routes.pair} label="Área das crianças" />
      </Surface></GridItem>
    </Grid>
  </Shell>;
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
  return <Shell><BrandText title>{titles[section]}</BrandText>{section==='settings'?<><NavLink to={routes.guardianCoordination} label="Gerenciar responsáveis" /><NavLink to={routes.tasks} label="Gerenciar tarefas" /><NavLink to={routes.invite} label="Aceitar convite" /></>:<Feedback state="empty" />}
    <NavLink to={section === 'settings' ? routes.family : routes.child} label="Voltar à área principal" />
  </Shell>;
}
