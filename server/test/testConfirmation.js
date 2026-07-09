const axios = require('axios');

const initiateUrl = 'http://localhost:5000/api/users/delete-request';
const confirmUrl = 'http://localhost:5000/api/users/delete-confirm';
const csrfUrl = 'http://localhost:5000/api/csrf-token';
const userId = 'testuserid123';

async function getCsrfTokenAndCookie() {
  const res = await axios.get(csrfUrl, { withCredentials: true });
  const csrfToken = res.data.csrfToken;
  const setCookie = res.headers['set-cookie'] || [];
  let cookie = '';
  if (setCookie.length > 0) {
    const csrfCookie = setCookie.find(c => c.startsWith('csrf_token='));
    if (csrfCookie) {
      cookie = csrfCookie.split(';')[0];
    }
  }
  return { csrfToken, cookie };
}

async function runConfirmationTest() {
  try {
    const { csrfToken, cookie } = await getCsrfTokenAndCookie();
    const axiosConfig = {
      headers: {
        'x-csrf-token': csrfToken,
        'Cookie': cookie,
        'Authorization': 'Bearer YOUR_ACCESS_TOKEN_HERE'
      },
      withCredentials: true
    };

    const initResponse = await axios.post(initiateUrl, { userId }, axiosConfig);
    console.log(`Initiation response: Status ${initResponse.status}, Data:`, initResponse.data);

    const confirmationToken = initResponse.data.confirmationToken || 'dummy-token';

    const start = process.hrtime.bigint();
    const confirmResponse = await axios.post(confirmUrl, { userId, confirmationToken }, axiosConfig);
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1e6;
    console.log(`Confirmation executed. Status: ${confirmResponse.status}, Time: ${durationMs.toFixed(2)} ms, Response:`, confirmResponse.data);
  } catch (error) {
    const end = process.hrtime.bigint();
    const durationMs = Number(end - (error.startTime || process.hrtime.bigint())) / 1e6;
    const status = error.response ? error.response.status : 'Error';
    const message = error.response ? error.response.data.message : error.message;
    console.log(`Action failed. Status: ${status}, Time: ${durationMs.toFixed(2)} ms, Message: ${message}`);
  }
}

runConfirmationTest();
