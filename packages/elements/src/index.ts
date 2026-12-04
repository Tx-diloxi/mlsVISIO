import { MlsVisioAgent, MlsVisioGuest } from './mlsvisio-call';

if (!customElements.get('mlsvisio-agent')) customElements.define('mlsvisio-agent', MlsVisioAgent);
if (!customElements.get('mlsvisio-guest')) customElements.define('mlsvisio-guest', MlsVisioGuest);

export { MlsVisioAgent, MlsVisioGuest };
export { createRoomId } from '@mlsvisio/core';
