'use client';
import { HomeFrame,HomeAreas,HomeAreaCard,HomeActionContent } from '@hackathon/ui';
import { routes,useAppNavigation } from '../navigation';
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
