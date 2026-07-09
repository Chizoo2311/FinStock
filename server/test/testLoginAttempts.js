const axios = require('axios');

const loginUrl = 'http://localhost:3000/api/auth/login'; 
const email = 'testuser@example.com';
const password = 'WrongPassword!';

async function runAttempts() {
  for (let i = 1; i <= 10; i++) {
    const start = process.hrtime.bigint();
    try {
      const response = await axios.post(loginUrl, { email, password });
      const end = process.hrtime.bigint();
      const durationMs = Number(end - start) / 1e6;
      console.log(`Attempt #${i}: Status ${response.status}, Time ${durationMs.toFixed(2)} ms`);
    } catch (error) {
      const end = process.hrtime.bigint();
      const durationMs = Number(end - start) / 1e6;
      const status = error.response ? error.response.status : 'Error';
      const message = error.response ? error.response.data.message : error.message;
      if (message && message.toLowerCase().includes('too many login attempts')) {
        console.log(`\x1b[31mAttempt #${i}: Status ${status}, Time ${durationMs.toFixed(2)} ms, Message: ${message}\x1b[0m`);
      } else {
        console.log(`Attempt #${i}: Status ${status}, Time ${durationMs.toFixed(2)} ms, Message: ${message}`);
      }
    }
  }
}

runAttempts();
