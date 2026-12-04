import '@mlsvisio/elements';
import { createRoomId } from '@mlsvisio/elements';

const params = new URLSearchParams(location.search);
let room = params.get('room');
if (!room) {
  room = createRoomId();
  params.set('room', room);
  history.replaceState(null, '', `?${params}`);
}

const call = document.getElementById('call')!;
call.setAttribute('api-key', import.meta.env.VITE_APIRTC_KEY);
call.setAttribute('room', room);
call.setAttribute('invite-url', new URL(`join.html?room=${room}`, location.href).href);
call.setAttribute('autostart', '');
