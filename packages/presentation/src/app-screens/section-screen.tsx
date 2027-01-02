'use client';
import { BrandText,Feedback,Surface,AccessPanel,RoutineColumns,RoutineFlex,useRoutineWide } from '@hackathon/ui';
import { routes } from '../navigation';
import { Shell } from './shell';
import { NavLink } from './nav-link';
export function SectionScreen({ section }: { section: 'agenda' | 'rewards' | 'settings' }) {
  const titles = { agenda: 'Agenda escolar', rewards: 'Recompensas', settings: 'Configurações' };
  const wide=useRoutineWide(),settings=section==='settings';
  return <Shell><AccessPanel wide={settings}><BrandText title>{titles[section]}</BrandText>{settings?<>
    <Surface><RoutineColumns wide={wide} testID="settings-actions">
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><NavLink to={routes.guardianCoordination} label="Gerenciar responsáveis"/></RoutineFlex>
      <RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><NavLink to={routes.invite} label="Aceitar convite"/></RoutineFlex>
    </RoutineColumns></Surface>
    <RoutineColumns wide={wide} testID="settings-footer"><RoutineFlex grow={wide?1:0} basis={wide?0:'auto'}><NavLink to={routes.family} label="Voltar à área principal"/></RoutineFlex>{wide&&<RoutineFlex/>}</RoutineColumns>
  </>:<><Feedback state="empty"/><NavLink to={routes.child} label="Voltar à área principal"/></>}
  </AccessPanel></Shell>;
}
