const { app, input } = require('@azure/functions');

const signalRInput = input.generic({
  type: 'signalRConnectionInfo',
  name: 'connectionInfo',
  hubName: 'destilacion',
  connectionStringSetting: 'AzureSignalRConnectionString',
});

// El frontend llama a este endpoint primero, ANTES de abrir el WebSocket —
// le devuelve la URL y el token temporal que necesita para conectarse
// directo al servicio de SignalR (por eso se llama "negotiate").
app.http('negotiate', {
  methods: ['POST', 'GET'],
  authLevel: 'anonymous',
  route: 'negotiate',
  extraInputs: [signalRInput],
  handler: async (request, context) => {
    return { jsonBody: context.extraInputs.get(signalRInput) };
  },
});
