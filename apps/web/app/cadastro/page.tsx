import { AccessRouteBoundary, GuardianEntryScreen } from '@hackathon/presentation';
export default function Page() { return <main><AccessRouteBoundary route="guardian-entry"><GuardianEntryScreen mode="signup" /></AccessRouteBoundary></main>; }
