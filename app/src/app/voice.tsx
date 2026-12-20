import { PlannedFeature } from '@/components/PlannedFeature';

export default function Voice() {
  return (
    <PlannedFeature
      title="Voice Mode"
      description="Voice conversations are part of the VOICE ENGINE, planned for Phase 2. Typing works today."
      planned={['Speech-to-text input', 'Natural text-to-speech replies', 'Live speaking indicator on the orb', 'Interrupt RUSH JR. mid-answer']}
    />
  );
}
