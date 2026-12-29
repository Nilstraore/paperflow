import { z } from 'zod';

// Sans ce réglage, zod essaie `new Function`, que la politique de sécurité du serveur interdit.
// Ce module est importé en premier : zod fait son essai dès la création des schémas.
z.config({ jitless: true });
