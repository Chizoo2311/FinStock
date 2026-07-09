
const initiateUrl = 'http://localhost:5000/api/users/delete-request';
const confirmUrl = 'http://localhost:5000/api/users/delete-confirm';

async function runConfirmationTest() {
  try {
    const initResponse = await axios.post(initiateUrl, { userId });
    console.log(`Initiation response: Status ${initResponse.status}, Data:`, initResponse.data);

    const confirmationToken = initResponse.data.confirmationToken || 'dummy-token';

    const start = process.hrtime.bigint();
    const confirmResponse = await axios.post(confirmUrl, { userId, confirmationToken });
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
