import type {Metadata} from 'next';
import type {PropsWithChildren} from 'react';
// The invitation fragment never enters an HTTP request; prevent subsequent
// navigation from sending a referrer without changing the trusted build config.
export const metadata:Metadata={referrer:'no-referrer'};
export default function InviteLayout({children}:PropsWithChildren){return children;}
