export function hardPointsDenial(error:unknown):boolean{
 return error instanceof Error&&['forbidden','unauthorized','invalid_state'].includes(error.message);
}
