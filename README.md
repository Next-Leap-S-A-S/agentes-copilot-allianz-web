# Diagnosticador de agentes de Copilot | Allianz

Página estática para la sesión 4 de la formación Copilot. Se publica en GitHub Pages: https://next-leap-s-a-s.github.io/agentes-copilot-allianz-web/

No usa servidor ni llaves. El diagnóstico, el flujo, las instrucciones y las pruebas se calculan en el navegador con las reglas de `scripts/reglas.js`. Lo que escribe el grupo queda en `localStorage`. Para análisis con IA, cada entregable ofrece un prompt que se pega en Microsoft 365 Copilot.

El diagrama usa Mermaid desde cdn.jsdelivr.net. Si está bloqueado, se muestran los pasos en tarjetas.

Los ejemplos salen de las sesiones 3 y 4 del curso. Si cambian allá, corre `node tools/ejemplos.mjs`.

La versión anterior con la API de Claude está en el repo privado `agentes-copilot-allianz` (necesita un servidor y no se desplegó porque Allianz bloquea Vercel).
