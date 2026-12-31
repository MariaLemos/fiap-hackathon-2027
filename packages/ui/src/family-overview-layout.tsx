import type { ReactNode } from 'react';
import { XStack, YStack, isWeb } from 'tamagui';
import { useWindowDimensions } from 'react-native';
import { RoutineAction, RoutineIconTile, RoutineText, useRoutineCompactScale, useRoutineWide } from './routine-layout';
import { brand } from './brand';
import { BrandBackdrop } from './brand-backdrop';

export function FamilyOverviewColumns({profiles,create}:{profiles:ReactNode;create:ReactNode}){
 const wide=useRoutineWide(),{width}=useWindowDimensions();
 return wide&&width>=900?<XStack testID="family-overview-columns" minWidth={0} gap={20} alignItems="flex-start">
  <YStack testID="family-profiles-column" flexGrow={0.8} flexBasis={0} flexShrink={1} minWidth={0} gap={16}>{profiles}</YStack>
  <YStack testID="family-create-column" flexGrow={1.2} flexBasis={0} flexShrink={1} minWidth={0} gap={16}>{create}</YStack>
 </XStack>:<YStack testID="family-overview-columns" minWidth={0} gap={16}>
  <YStack testID="family-profiles-column" gap={16} minWidth={0}>{profiles}</YStack>
  <YStack testID="family-create-column" gap={16} minWidth={0}>{create}</YStack>
 </YStack>;
}

export function FamilyProfileRow({name,index,disabled,onOpen,avatarKey="star"}:{name:string;index:number;disabled:boolean;onOpen:()=>void;avatarKey?:string}){
 const large=useRoutineCompactScale();
 const identity=<XStack alignItems="center" gap={10} minWidth={0} flexShrink={1} testID={'family-profile-identity-'+index}>
  <RoutineIconTile name={avatarKey} size={40} fill={brand.iconLavender} color={brand.primary} testID={'family-profile-avatar-'+index}/>
  <YStack flexGrow={1} flexShrink={1} minWidth={0}><RoutineText bold size={16} testID={'family-profile-name-'+index}>{name}</RoutineText></YStack>
 </XStack>;
 // Keep the two stable Maestro fixture selectors literal; remaining profiles use the same indexed contract.
 const actionProps={kind:'primary' as const,label:'Acesso de '+name,display:'Acesso',onPress:onOpen,disabled};
 const action=index===0?<RoutineAction {...actionProps} testID="family-profile-access-0"/>:
  index===1?<RoutineAction {...actionProps} testID="family-profile-access-1"/>:
  <RoutineAction {...actionProps} testID={'family-profile-access-'+index}/>;
 return <YStack testID={'family-profile-row-'+index} backgroundColor={brand.surface} borderRadius={14} padding={12} gap={10} minWidth={0}>
  {large?<>{identity}{action}</>:<XStack minWidth={0} alignItems="center" flexWrap="wrap" gap={10}>
   <YStack flexGrow={1} flexShrink={1} flexBasis={120} minWidth={0}>{identity}</YStack>{action}
  </XStack>}
 </YStack>;
}

/** Format only the visible title; the stored family name is never rewritten. */
function familyTitle(name:string){
 const clean=name.trim();
 if(/^fam[ií]lia(?:\s|$)/i.test(clean))return clean.replace(/^fam[ií]lia/i, 'Família');
 return 'Família '+clean.charAt(0).toUpperCase()+clean.slice(1);
}

function FamilyPolaroid({wide}:{wide:boolean}){
 const width=wide?132:82,photo=wide?116:68;
 return <YStack testID="family-polaroid" pointerEvents="none" flexShrink={0} width={width}
   padding={wide?8:7} paddingBottom={wide?17:12} backgroundColor={brand.surface}
   borderRadius={5} alignItems="center" style={{transform:[{rotate:'3deg'}]}}
   {...(isWeb?{'aria-hidden':true}:{accessible:false,importantForAccessibility:'no-hide-descendants' as const})}>
  <YStack width={photo} height={photo*.68} borderRadius={3} backgroundColor={brand.lavender} overflow="hidden" alignItems="center" justifyContent="center">
   <XStack alignItems="flex-end" gap={3}>
    {[{color:brand.primary,scale:1},{color:brand.coral,scale:.73},{color:brand.primary,scale:.92}].map(({color,scale},i)=><YStack key={i} alignItems="center" gap={2}>
     <YStack width={photo*.18*scale} height={photo*.18*scale} borderRadius={photo*.09*scale} backgroundColor={color}/>
     <YStack width={photo*.27*scale} height={photo*.24*scale} borderTopLeftRadius={photo*.14*scale} borderTopRightRadius={photo*.14*scale} borderBottomLeftRadius={3} borderBottomRightRadius={3} backgroundColor={color}/>
    </YStack>)}
   </XStack>
  </YStack>
 </YStack>;
}

export function FamilyOverviewBanner({name,guardianName,actions}:{name:string;guardianName:string;actions:ReactNode}){
 const wide=useRoutineWide(),large=useRoutineCompactScale(),title=familyTitle(name);
 const greeting=<YStack flexGrow={wide||large?undefined:1} flexShrink={wide||large?undefined:1} flexBasis={wide||large?undefined:0} minWidth={0} gap={4}>
  <RoutineText color={brand.surface} size={16}>Olá, {guardianName}! Vamos celebrar os pequenos passos de cada dia.</RoutineText>
 </YStack>;
 const titleText=<RoutineText heading bold size={wide?38:title.length>24?22:28} color={brand.surface} testID="family-overview-title">{title}</RoutineText>;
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
