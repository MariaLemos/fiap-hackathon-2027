import { YStack } from 'tamagui';
import { taskStatusColors } from './tokens';
import { RoutineText } from './routine-text';

export function RoutineStatus({label,kind,overdue=false,compact=false}:{label:string;kind:Exclude<keyof typeof taskStatusColors,'overdue'>;overdue?:boolean;compact?:boolean}){
 const state=overdue?'overdue':kind,{fill,text,outlined}=taskStatusColors[state];
 return <YStack testID={'routine-status-'+state} alignSelf="flex-start" maxWidth="100%" backgroundColor={fill} borderRadius={20} borderWidth={outlined?1:0} borderColor={text} paddingHorizontal={compact?8:10} paddingVertical={compact?2:4}>
  <RoutineText size={12} bold color={text}>{label}</RoutineText>
 </YStack>;
}
