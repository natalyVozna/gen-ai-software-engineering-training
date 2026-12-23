'use strict';

const { createServer } = require('./server');

const port = Number(process.env.PORT || 3000);
createServer().listen(port, () => console.log(`Tasks API on http://localhost:${port}`));
