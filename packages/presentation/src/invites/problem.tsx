'use client';
import type { AccessError } from '@hackathon/core';
import { AccessNotice } from '@hackathon/ui';
import { accessErrorMessage } from '../family-access-views';
export function Problem({error}:{error?:AccessError}){return error?<AccessNotice kind="error">{error==='invalid_code'?'Não foi possível aceitar este convite. Confira o código, o e-mail confirmado e se o convite ainda está válido.':accessErrorMessage(error)}</AccessNotice>:null;}
