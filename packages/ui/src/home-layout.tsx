import type { ReactNode } from 'react';
import { ScrollView, XStack, YStack, Text, isWeb } from 'tamagui';
import { brand } from './brand';
import { BrandCanvas } from './brand-backdrop';
import { RoutineGlyph, RoutineText, routineTone, useRoutineCompactScale, useRoutineWide } from './routine-layout';

const decoration = isWeb ? {'aria-hidden': true as const} : {accessible: false, importantForAccessibility: 'no-hide-descendants' as const};

type Area='guardian'|'child';
/** Original small shared illustration constructed with existing brand tokens and glyphs. */
function HomeIllustration({area}:{area:Area}){
 const guardian=area==='guardian';
 return <YStack testID={'home-art-'+area} position="relative" width={80} height={76} flexShrink={0} pointerEvents="none" {...decoration}>
  <YStack position="absolute" left={6} top={3} width={66} height={66} borderRadius={33} backgroundColor={guardian?brand.mint:brand.honey}/>
  <YStack position="absolute" left={14} top={13} width={48} height={48} borderRadius={15} backgroundColor={brand.surface} alignItems="center" justifyContent="center" style={{transform:[{rotate:guardian?'-8deg':'8deg'}]}}>
   <RoutineGlyph name={guardian?'calendar':'star'} color={brand.primary} size={30}/>
  </YStack>
  <YStack position="absolute" right={0} bottom={4} width={28} height={28} borderRadius={14} backgroundColor={brand.primary} alignItems="center" justifyContent="center">
   <RoutineGlyph name={guardian?'check':'book'} color={brand.surface} size={16}/>
  </YStack>
  <Text position="absolute" left={0} top={0} color={brand.primary} fontSize={17} lineHeight={1}>✦</Text>
  <YStack position="absolute" right={2} top={7} width={7} height={7} borderRadius={4} backgroundColor={guardian?brand.honey:brand.coral}/>
 </YStack>;
}

export function HomeFrame({logo,children}:{logo:ReactNode;children:ReactNode}){
 const wide=useRoutineWide();
 return <BrandCanvas><ScrollView flex={1} width="100%" backgroundColor="transparent" position="relative" zIndex={1} contentContainerStyle={{flexGrow:1}}>
  <YStack flexGrow={1} width="100%" position="relative" justifyContent={wide?'center':'flex-start'}>
   <YStack width="100%" maxWidth={940} alignSelf="center" position="relative" zIndex={1} paddingHorizontal={wide?36:20} paddingVertical={wide?52:20} gap={wide?30:20}>
    <YStack alignItems="center" gap={wide?14:10}>
     {logo}
     <RoutineText heading bold center color={brand.primary} size={wide?40:28} testID="home-title">Pequenos passos, grandes conquistas</RoutineText>
     <RoutineText center size={wide?18:16} color={brand.muted}>Uma rotina mais leve para crescer em família.</RoutineText>
    </YStack>
    {children}
   </YStack>
  </YStack>
 </ScrollView></BrandCanvas>;
}

export function HomeAreas({children}:{children:ReactNode}){
 const wide=useRoutineWide();
 return wide?<XStack minWidth={0} gap={24} alignItems="stretch" testID="home-areas">{children}</XStack>:
  <YStack gap={16} minWidth={0} testID="home-areas">{children}</YStack>;
}

export function HomeAreaCard({area,title,description,action}:{area:Area;title:string;description:string;action:ReactNode}){
 const wide=useRoutineWide(),large=useRoutineCompactScale();
 const guardian=area==='guardian';
 return <YStack testID={'home-card-'+area} flexGrow={wide?1:0} flexBasis={wide?0:undefined} flexShrink={1} minWidth={0} maxWidth="100%"
  backgroundColor={guardian?brand.surface:brand.panelLavender} borderWidth={1} borderColor={routineTone.line} borderRadius={24}
  {...(isWeb?{boxShadow:'0 8px 24px rgba(37,35,67,0.07)'}:{})}
  padding={wide?24:16} gap={wide?16:12}>
  <XStack gap={12} alignItems="center" minWidth={0}>
   <YStack flexGrow={1} flexShrink={1} flexBasis={0} minWidth={0}><RoutineText heading bold size={wide?22:20}>{title}</RoutineText></YStack>
   {!large&&<HomeIllustration area={area}/>}
  </XStack>
  <YStack flexGrow={wide?1:0} minWidth={0}><RoutineText color={brand.muted}>{description}</RoutineText></YStack>
  {action}
 </YStack>;
}

/** Contents of a real navigation link, styled as the primary choice button. */
export function HomeActionContent({label}:{label:string}){
 return <XStack gap={10} alignItems="center" justifyContent="center" minWidth={0} flexShrink={1}>
  <RoutineText bold size={16} color={brand.surface} center>{label}</RoutineText>
  <RoutineGlyph name="right" color={brand.surface} size={18}/>
 </XStack>;
}
