'use client';
import { useFamilyAccess } from '../family-access-provider';
export const useContextFromScope = () => {
  const { state } = useFamilyAccess();
  return state.status === 'ready' ? state.context : null;
};
