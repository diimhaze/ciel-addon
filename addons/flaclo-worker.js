import { WorkerEntrypoint } from 'cloudflare:workers';
import flaclo, { handleFlacloInternal } from './flaclo.js';

export default flaclo;

// Only Workers with an explicit service binding can invoke this entrypoint.
export class CielFlacloInternal extends WorkerEntrypoint {
  fetch(request) {
    return handleFlacloInternal(request,this.env,this.ctx);
  }
}
