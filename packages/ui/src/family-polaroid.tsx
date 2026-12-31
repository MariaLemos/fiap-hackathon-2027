import { XStack,YStack,isWeb } from 'tamagui';
import { brand } from './tokens';

export function FamilyPolaroid({wide}:{wide:boolean}){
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
