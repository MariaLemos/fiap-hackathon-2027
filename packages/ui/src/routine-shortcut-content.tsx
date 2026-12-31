import { YStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineRow } from './routine-row';
import { RoutineFlex } from './routine-flex';
import { RoutineIconTile } from './routine-icon-tile';
import { RoutineText } from './routine-text';
import { RoutineGlyph } from './routine-glyph';

export function RoutineShortcutContent({name,label,wide}:{name:string;label:string;wide:boolean}){
 return <YStack flexGrow={1} minWidth={0} gap={8}>{wide?<RoutineRow gap={12}><RoutineIconTile name={name} color={brand.primary} fill={brand.surface}/><RoutineFlex><RoutineText bold>{label}</RoutineText></RoutineFlex><RoutineGlyph name="right" color={brand.primary} size={18}/></RoutineRow>:<><RoutineRow><RoutineIconTile name={name} color={brand.primary} fill={brand.surface}/><RoutineFlex/><RoutineGlyph name="right" color={brand.primary} size={18}/></RoutineRow><RoutineText size={14} bold>{label}</RoutineText></>}</YStack>;
}
