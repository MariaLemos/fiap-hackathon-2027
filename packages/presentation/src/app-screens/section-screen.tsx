'use client';
import { BrandText,Feedback,Surface,AccessPanel } from '@hackathon/ui';
import { routes } from '../navigation';
import { Shell } from './shell';
import { NavLink } from './nav-link';
export function SectionScreen({ section }: { section: 'agenda' | 'rewards' | 'settings' }) {
  const titles = { agenda: 'Agenda escolar', rewards: 'Recompensas', settings: 'Configurações' };
  return <Shell><AccessPanel wide={section==='settings'}><BrandText title>{titles[section]}</BrandText>{section==='settings'?<Surface><NavLink to={routes.guardianCoordination} label="Gerenciar responsáveis" /><NavLink to={routes.tasks} label="Gerenciar tarefas" /><NavLink to={routes.invite} label="Aceitar convite" /></Surface>:<Feedback state="empty" />}
    <NavLink to={section === 'settings' ? routes.family : routes.child} label="Voltar à área principal" />
  </AccessPanel></Shell>;
}
