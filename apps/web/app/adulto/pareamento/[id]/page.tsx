import { AccessRouteBoundary, PairingAuthorizationScreen } from '@hackathon/presentation';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <main><AccessRouteBoundary route="guardian"><PairingAuthorizationScreen childId={(await params).id} /></AccessRouteBoundary></main>;
}
