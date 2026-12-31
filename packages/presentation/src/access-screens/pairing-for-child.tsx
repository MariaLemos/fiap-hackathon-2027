'use client';
import { useEffect,useRef,useState } from 'react';
import { useQuery,useQueryClient } from '@tanstack/react-query';
import type { AccessError,ChildSummary,DeviceSummary,FamilySummary,PairingCode,Result } from '@hackathon/core';
import { useFamilyAccess } from '../family-access-provider';
import { useAppNavigation,routes } from '../navigation';
import { PairingAuthorizationView } from '../family-access-views';
import { unavailable } from './access-screen-result';
function displayInstant(value: string, timezone: string) {
  try {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return 'Horário indisponível';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: timezone }).format(date);
  } catch { return 'Horário indisponível'; }
}
export function PairingForChild({ child, family }: { child: ChildSummary; family: FamilySummary }) {
  const { port, epoch } = useFamilyAccess();
  const navigation = useAppNavigation();
  const queryClient = useQueryClient();
  const queryKey = ['family-access-devices', epoch, child.id] as const;
  const devices = useQuery({
    queryKey,
    queryFn: async () => {
      const result = await (port ? port.listChildDevices({ childId: child.id }) : unavailable<DeviceSummary[]>());
      if (!result.ok) throw new Error(result.error);
      return result.data;
    }, gcTime: 0, staleTime: 0,
  });
  const [code, setCode] = useState<PairingCode>();
  const [selected, setSelected] = useState<string>();
  const [pending, setPending] = useState(false);
  const [errorCode, setError] = useState<AccessError>();
  const busy = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!code) return;
    const remaining = Date.parse(code.expiresAt) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) { setCode(undefined); return; }
    const timer = setTimeout(() => setCode(undefined), remaining);
    return () => clearTimeout(timer);
  }, [code]);
  async function perform<T>(operation: () => Promise<Result<T>>, success: (value: T) => void) {
    if (!port || busy.current) return;
    busy.current = true; setPending(true); setError(undefined);
    try {
      const result = await operation();
      if (mounted.current) {
        if (result.ok) success(result.data); else setError(result.error);
      }
    } catch { if (mounted.current) setError('unavailable'); }
    finally { busy.current = false; if (mounted.current) setPending(false); }
  }
  const visibleDevices = devices.isSuccess ? devices.data : [];
  const displayDevices = visibleDevices.map(device => ({
    id: device.id, label: device.label ?? 'Aparelho sem nome', createdAtLabel: displayInstant(device.createdAt, family.timezone),
    revokedAtLabel: device.revokedAt ? displayInstant(device.revokedAt, family.timezone) : null,
  }));
  // Temporary code is never held in QueryClient or persistent storage.
  return <PairingAuthorizationView logo={navigation.logo} childName={child.displayName}
    code={code ? { id: code.id, code: code.code, expiresAtLabel: displayInstant(code.expiresAt, family.timezone) } : undefined}
    devices={displayDevices} devicesState={devices.isError ? 'error' : devices.isPending ? 'loading' : 'ready'}
    devicesRefreshing={devices.isFetching} onRefreshDevices={() => { void devices.refetch(); }}
    onRetryDevices={() => { void devices.refetch(); }} selectedAccessId={selected} pending={pending} errorCode={errorCode}
    onGenerate={() => { if(port) void perform(() => port.generatePairingCode({ childId: child.id }), setCode); }}
    onRevokeCode={codeId => { if(port) void perform(() => port.revokePairingCode({ codeId }), () => setCode(undefined)); }}
    onSelectDevice={setSelected}
    onConfirmRevocation={accessId => { if(port) void perform(() => port.revokeProfileAccess({ accessId }), () => {
      setSelected(undefined); void queryClient.invalidateQueries({ queryKey, exact: true });
    }); }}
    onCancelRevocation={() => setSelected(undefined)} onBack={() => navigation.replace(routes.family)} />;
}
