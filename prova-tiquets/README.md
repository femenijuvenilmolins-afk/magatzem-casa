# Magatzem · Pilot de tiquets pendents
Prova aïllada de l’entrada d’un PDF amb text, sense Outlook ni Firebase.
Només accepta el document fictici incorporat i variants de la mateixa plantilla.
No s’ha validat cap format comercial. No substitueix ni modifica el lector de producció.

1. Serveix el repositori per HTTPS o a localhost i obre la ruta `/prova-tiquets/`.
2. «Rebre un PDF fictici» llegeix tres articles que sumen 5,67 €, i deixa l’estoc de prova a zero.
3. Rebre’l de nou no crea cap pendent més. «Provar un total incorrecte» crea un tiquet no confirmable.
4. «Confirmar compra de prova» només abona l’estoc a l’espai local del pilot, una vegada.
5. Les dades de prova es mantenen en aquest navegador. «Reiniciar la prova» les elimina. Cap PDF es puja a la xarxa.
6. Abans d’integrar Outlook, cal provar un PDF real i una ruta privada d’entrada a cost zero.

Proves locals: `node --test prova-tiquets/inbox.test.mjs` (Node 20+ i pdftotext).
