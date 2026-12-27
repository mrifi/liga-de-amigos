# Chapas caóticas

Fútbol de chapas para el móvil, en tiempo real y online. Es independiente de la Liga de Amigos: solo comparte servidor.

- `engine.js`: física, bots y reglas de «Sin freno». Lo usan el móvil y el servidor.
- `index.html`: el juego entero (menú, dibujo, sonido, «Por turnos» y cliente online).
- `server.js`: página y salas online por WebSocket. El servidor manda en el partido.
- `deploy.sh`: contenedor `chapas` en el VPS. Se relanza solo cuando cambia algo de esta carpeta.

En local: `npm install && node server.js` y abre http://localhost:8080. `LAG=45 node server.js` simula retraso.
