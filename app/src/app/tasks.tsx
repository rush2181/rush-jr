import { PlannedFeature } from '@/components/PlannedFeature';

export default function Tasks() {
  return (
    <PlannedFeature
      title="Tasks"
      description="Tasks belong to the ACTION ENGINE, planned for Phase 3. RUSH JR. won't pretend to save tasks until this exists."
      planned={['Create and list tasks from conversation', 'Prepare calendar events', 'Explicit approval before any important action', 'Multi-step plans you can review']}
    />
  );
}
