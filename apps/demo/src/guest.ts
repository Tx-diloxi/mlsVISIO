import '@mlsvisio/elements';

const room = new URLSearchParams(location.search).get('room');
const call = document.getElementById('call')!;
call.setAttribute('api-key', import.meta.env.VITE_APIRTC_KEY);
if (room) call.setAttribute('room', room);
