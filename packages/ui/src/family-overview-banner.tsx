import type { ReactNode } from 'react';
import { XStack,YStack } from 'tamagui';
import { brand } from './tokens';
import { RoutineText } from './routine-text';
import { useRoutineWide,useRoutineCompactScale } from './routine-responsive';
import { BrandBackdrop } from './brand-backdrop';
import { FamilyPolaroid } from './family-polaroid';

/** Format only the visible title; the stored family name is never rewritten. */
function familyTitle(name:string){
 const clean=name.trim();
 if(/^fam[ií]lia(?:\s|$)/i.test(clean))return clean.replace(/^fam[ií]lia/i, 'Família');
 return 'Família '+clean.charAt(0).toUpperCase()+clean.slice(1);
}

export function FamilyOverviewBanner({name,guardianName,actions}:{name:string;guardianName:string;actions:ReactNode}){
 const wide=useRoutineWide(),large=useRoutineCompactScale(),title=familyTitle(name);
 const greeting=<YStack flexGrow={wide||large?undefined:1} flexShrink={wide||large?undefined:1} flexBasis={wide||large?undefined:0} minWidth={0} gap={4}>
  <RoutineText color={brand.surface} size={16}>Olá, {guardianName}! Vamos celebrar os pequenos passos de cada dia.</RoutineText>
 </YStack>;
 const titleText=<RoutineText heading level={1} bold size={wide?38:title.length>24?22:28} color={brand.surface} testID="family-overview-title">{title}</RoutineText>;
 return <YStack testID="family-banner" minWidth={0} minHeight={wide?158:170} position="relative"
   backgroundColor={brand.primary} borderRadius={22} padding={wide?20:16} gap={wide?12:10} justifyContent="center">
  <BrandBackdrop tone="banner" radius={22}/>
  {wide?<XStack testID="family-banner-title-row" position="relative" zIndex={1} minWidth={0} alignItems="flex-start" gap={20}>
   <YStack flexShrink={0} paddingTop={4}><FamilyPolaroid wide/></YStack>
   <YStack flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0} gap={8}>{titleText}{greeting}</YStack>
   <XStack flexShrink={0} alignItems="center" gap={6} paddingTop={2}>{actions}</XStack>
  </XStack>:<>
   <XStack testID="family-banner-title-row" position="relative" zIndex={1} minWidth={0} alignItems="center" gap={6}>
    <YStack flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0}>{titleText}</YStack>{actions}
   </XStack>
   {large?<YStack position="relative" zIndex={1} gap={12}><YStack alignSelf="flex-start"><FamilyPolaroid wide={false}/></YStack>{greeting}</YStack>:
    <XStack position="relative" zIndex={1} minWidth={0} alignItems="center" gap={12}><FamilyPolaroid wide={false}/>{greeting}</XStack>}
  </>}
 </YStack>;
}
