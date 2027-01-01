import type { ConfirmationProvenance } from '@hackathon/core';
import { RoutineStack,RoutineText,brand } from '@hackathon/ui';
import { historyTimestamp } from './points-history-format';

/** Render only authoritative confirmation, never inferred from points or viewer. */
export function ConfirmationProvenanceLabel({confirmation,testID}:{confirmation:ConfirmationProvenance;testID:string}){
 return <RoutineStack gap={2} testID={testID}>
  <RoutineText size={14} color={brand.muted}>Confirmado por {confirmation.actorName} ({confirmation.actorKind==='guardian'?'responsável':'criança'})</RoutineText>
  <RoutineText size={13} color={brand.muted}>{historyTimestamp(confirmation.confirmedAt,confirmation.timezone)}</RoutineText>
 </RoutineStack>;
}
