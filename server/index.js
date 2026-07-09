// Backwards-compatible entrypoint — require the main server file
// This allows starting the server with `node index.js` or tools that expect index.js
const { startServer } = require('./server.js');

startServer().catch((err) => {
	console.error('Server startup failed:', err.message);
	process.exit(1);
});
