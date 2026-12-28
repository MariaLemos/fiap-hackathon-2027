import { AccessRouteBoundary, TaskDetailsScreen } from '@hackathon/presentation';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <main><AccessRouteBoundary route="child"><TaskDetailsScreen id={(await params).id} /></AccessRouteBoundary></main>;
}
