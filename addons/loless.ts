import upstream from '../upstream/loless/src/adapters/worker.js';
import { protect } from '../shared/worker.js';
export default protect('loless',(request,env) => upstream.fetch(request,{
  ...env, SECRET_ID:env.TRACK_ID_SECRET, PROVIDER_MODE:'multi'
}),{checkValidLossless:true});
