import { useSyncExternalStore } from 'react';
import { useWindowDimensions } from 'react-native';
import { isWeb } from 'tamagui';

// SSR and the first hydration render must choose the same compact layout.
// On client-only navigation the real viewport is available immediately.
const subscribe=()=>()=>{};
const clientSnapshot=()=>true;
const serverSnapshot=()=>false;
function useViewportReady(){const ready=useSyncExternalStore(subscribe,clientSnapshot,serverSnapshot);return !isWeb||ready;}

export function useRoutineWide(){const {width,fontScale}=useWindowDimensions(),ready=useViewportReady();return ready&&width>=768&&(fontScale??1)<=1.3;}
export function useRoutineCompactScale(){const {fontScale}=useWindowDimensions(),ready=useViewportReady();return ready&&(fontScale??1)>1.3;}
