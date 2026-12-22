// Für Cloudflare Pages: leitet /api/* an die gemeinsame Bestenliste weiter.
import {bestenliste} from '../../api.js';
export const onRequest = ({request, env}) => bestenliste(request, env);
