import type { AccessError } from '@hackathon/core';
import { AccessNotice } from '@hackathon/ui';
import { accessErrorMessage } from '../access-views/access-error-message';
export function Problems({error,invalid}:{error?:AccessError;invalid:boolean}){return <>{invalid&&<AccessNotice kind="error">Revise os campos e seleções indicados antes de salvar.</AccessNotice>}{error&&<AccessNotice kind="error">{accessErrorMessage(error)}</AccessNotice>}</>;}
