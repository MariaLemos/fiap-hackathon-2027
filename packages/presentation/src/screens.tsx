'use client';
import { BrandText, BrandButton, Surface, Feedback, Grid, GridItem, ScreenFrame } from '@hackathon/ui';
import type { PropsWithChildren } from 'react';
import { routes, useAppNavigation, validTaskId, type AppRoute } from './navigation';
function NavLink({ to, label }: { to: AppRoute; label: string }) {
  const { Link } = useAppNavigation();
  return <Link to={to} label={label}><BrandText>{label}</BrandText></Link>;
}
function Shell({ children, home = false }: PropsWithChildren<{ home?: boolean }>) {
  const { logo } = useAppNavigation();
  return <ScreenFrame logo={logo} navigation={!home && <NavLink to={routes.home} label="Início" />}>{children}</ScreenFrame>;
}
export function HomeScreen() {
  return <Shell home>
    <BrandText title>Pequenos passos, grandes conquistas</BrandText>
    <BrandText>Uma rotina mais leve para crescer em família.</BrandText>
    <Grid>
      <GridItem><Surface tone="support"><BrandText title>Para responsáveis</BrandText>
        <BrandText>Organize a rotina e acompanhe o crescimento das crianças.</BrandText>
        <NavLink to={routes.adult} label="Área dos responsáveis" />
      </Surface></GridItem>
      <GridItem><Surface tone="reward"><BrandText title>Para crianças</BrandText>
        <BrandText>Descubra as atividades do dia e acompanhe suas conquistas.</BrandText>
        <NavLink to={routes.child} label="Área das crianças" />
      </Surface></GridItem>
    </Grid>
    <BrandText>Ambiente de demonstração. Nenhum perfil ou dado real está conectado.</BrandText>
  </Shell>;
}
export function AdultScreen() {
  return <Shell>
    <BrandText title>Área dos responsáveis</BrandText>
    <BrandText>Acompanhe a rotina da família, um passo de cada vez.</BrandText>
    <Surface tone="support"><BrandText title>Visão da família</BrandText><Feedback state="empty" /></Surface>
    <Surface><BrandText title>Preferências</BrandText><NavLink to={routes.settings} label="Configurações" /></Surface>
  </Shell>;
}
export function ChildScreen() {
  const navigation = useAppNavigation();
  return <Shell>
    <BrandText title>Meu dia</BrandText>
    <Surface tone="reward"><BrandText title>Seu próximo passo</BrandText><BrandText>Vamos explorar uma atividade de exemplo?</BrandText>
      <BrandButton onPress={() => navigation.push(routes.task('demo-1'))}>Ver atividade de exemplo</BrandButton>
    </Surface>
    <Grid><GridItem><Surface tone="support"><BrandText title>Agenda</BrandText><NavLink to={routes.agenda} label="Ver agenda" /></Surface></GridItem>
      <GridItem><Surface tone="attention"><BrandText title>Conquistas</BrandText><NavLink to={routes.rewards} label="Ver recompensas" /></Surface></GridItem></Grid>
    <BrandText>Exemplo visual: as atividades reais serão conectadas nas próximas etapas.</BrandText>
  </Shell>;
}
export function TaskDetailsScreen({ id }: { id: unknown }) {
  const navigation = useAppNavigation();
  return <Shell>
    <BrandText title>Detalhes da atividade</BrandText>
    {validTaskId(id) && id === 'demo-1' ? <Surface tone="support"><BrandText title>Preparar o material escolar</BrandText>
      <BrandText>Atividade de demonstração. Não registra pontos nem altera uma rotina.</BrandText></Surface> : <Feedback state="error" />}
    <BrandButton onPress={() => navigation.replace(routes.child)}>Voltar para Meu dia</BrandButton>
  </Shell>;
}
export function SectionScreen({ section }: { section: 'agenda' | 'rewards' | 'settings' }) {
  const titles = { agenda: 'Agenda escolar', rewards: 'Recompensas', settings: 'Configurações' };
  return <Shell><BrandText title>{titles[section]}</BrandText><Feedback state="empty" />
    <NavLink to={section === 'settings' ? routes.adult : routes.child} label="Voltar à área principal" />
  </Shell>;
}
