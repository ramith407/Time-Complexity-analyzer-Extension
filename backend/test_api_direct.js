const https = require('https');
require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("Error: GEMINI_API_KEY is not defined in .env");
  process.exit(1);
}

const modelsToTest = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-pro-latest',
  'gemini-3.5-flash'
];

function testModel(modelName) {
  return new Promise((resolve) => {
    const data = JSON.stringify({
      contents: [{
        parts: [{
          text: "Hi"
        }]
      }]
    });

    const options = {
      hostname: 'generativelanguage.googleapis.com',
      port: 443,
      path: `/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
      }
    };

    const req = https.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => { responseData += chunk; });
      res.on('end', () => {
        if (res.statusCode === 200) {
          resolve({ model: modelName, success: true, status: res.statusCode });
        } else {
          let msg = '';
          try {
            const parsed = JSON.parse(responseData);
            msg = parsed.error ? parsed.error.message : responseData;
          } catch(e) {
            msg = responseData;
          }
          resolve({ model: modelName, success: false, status: res.statusCode, error: msg });
        }
      });
    });

    req.on('error', (err) => {
      resolve({ model: modelName, success: false, error: err.message });
    });

    req.write(data);
    req.end();
  });
}

(async () => {
  console.log("Testing models for active quota...");
  for (const model of modelsToTest) {
    const res = await testModel(model);
    if (res.success) {
      console.log(`✅ Model '${res.model}' works! (Status 200)`);
    } else {
      console.log(`❌ Model '${res.model}' failed (Status ${res.status}): ${res.error.substring(0, 120)}...`);
    }
  }
})();
