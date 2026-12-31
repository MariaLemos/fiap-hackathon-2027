'use client';
import { RoutineText,brand } from '@hackathon/ui';
import { useAppNavigation,type AppRoute } from '../navigation';
export function NavLink({ to, label }: { to: AppRoute; label: string }) {
  const { Link } = useAppNavigation();
  return <Link to={to} label={label} tone="section-action"><RoutineText center bold color={brand.primary}>{label}</RoutineText></Link>;
}
