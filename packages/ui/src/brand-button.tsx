import type { PropsWithChildren } from 'react';
import { Button } from './button';

export function BrandButton({children,onPress}:PropsWithChildren<{onPress:()=>void}>){
 return <Button variant="primary" onPress={onPress}>{children}</Button>;
}
