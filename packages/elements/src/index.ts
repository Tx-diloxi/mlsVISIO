import { ViziewAgent, ViziewGuest } from './viziew-call';

if (!customElements.get('viziew-agent')) customElements.define('viziew-agent', ViziewAgent);
if (!customElements.get('viziew-guest')) customElements.define('viziew-guest', ViziewGuest);

export { ViziewAgent, ViziewGuest };
export { createRoomId } from '@viziew/core';
