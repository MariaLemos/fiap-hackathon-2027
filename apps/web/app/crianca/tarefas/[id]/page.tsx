import { TaskDetailsScreen } from '@hackathon/presentation';
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <main><TaskDetailsScreen id={(await params).id} /></main>;
}
