const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const CLASSIFICATIONS_FILE = path.join(__dirname, 'camera-classifications.json');

// Load existing classifications
let classifications = {};
try {
    if (fs.existsSync(CLASSIFICATIONS_FILE)) {
        classifications = JSON.parse(fs.readFileSync(CLASSIFICATIONS_FILE, 'utf8'));
        console.log(`Loaded ${Object.keys(classifications).length} existing classifications`);
    }
} catch (e) {
    console.log('No existing classifications found');
}

function saveClassifications() {
    fs.writeFileSync(CLASSIFICATIONS_FILE, JSON.stringify(classifications, null, 2));
}

// Fetch image as base64
async function fetchImageBase64(url) {
    return new Promise((resolve, reject) => {
        https.get(url, (res) => {
            const chunks = [];
            res.on('data', chunk => chunks.push(chunk));
            res.on('end', () => {
                const buffer = Buffer.concat(chunks);
                resolve(buffer.toString('base64'));
            });
            res.on('error', reject);
        }).on('error', reject);
    });
}

// OpenAI API key from environment variable
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;

// Classify image using GPT-4o-mini
async function classifyImage(imageUrl, cameraName) {
    const requestBody = JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 20,
        messages: [{
            role: 'user',
            content: [
                {
                    type: 'image_url',
                    image_url: { url: imageUrl, detail: 'low' }
                },
                {
                    type: 'text',
                    text: `Classify this NYC traffic camera image into ONE category:
- PROTEST: visible crowd gathering, protesters, signs, march, demonstration
- CROWD: significant number of pedestrians but not a protest
- TRAFFIC: normal street/vehicle traffic, few or no pedestrians
- EMPTY: street is mostly empty

Reply with ONLY the category name (PROTEST, CROWD, TRAFFIC, or EMPTY), nothing else.`
                }
            ]
        }]
    });
    
    return new Promise((resolve, reject) => {
        const req = https.request({
            hostname: 'api.openai.com',
            path: '/v1/chat/completions',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${OPENAI_API_KEY}`
            }
        }, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const json = JSON.parse(data);
                    if (json.choices && json.choices[0]?.message?.content) {
                        const category = json.choices[0].message.content.trim().toUpperCase();
                        resolve(category);
                    } else {
                        reject(new Error('Invalid response: ' + data));
                    }
                } catch (e) {
                    reject(e);
                }
            });
        });
        req.on('error', reject);
        req.write(requestBody);
        req.end();
    });
}

const server = http.createServer(async (req, res) => {
    // CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }
    
    const url = new URL(req.url, `http://${req.headers.host}`);
    
    if (url.pathname === '/' || url.pathname === '/index.html') {
        res.setHeader('Content-Type', 'text/html');
        fs.createReadStream(path.join(__dirname, 'protest-finder.html')).pipe(res);
    } 
    else if (url.pathname === '/api/cameras') {
        // Proxy to NYC camera API
        https.get('https://webcams.nyctmc.org/api/cameras', (apiRes) => {
            res.setHeader('Content-Type', 'application/json');
            apiRes.pipe(res);
        }).on('error', (e) => {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: e.message }));
        });
    }
    else if (url.pathname === '/api/classifications') {
        // Return saved classifications
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(classifications));
    }
    else if (url.pathname === '/api/classify' && req.method === 'POST') {
        // Classify a batch of cameras
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', async () => {
            try {
                const { cameras } = JSON.parse(body);
                const results = {};
                
                for (const cam of cameras) {
                    try {
                        console.log(`Classifying: ${cam.name}`);
                        const category = await classifyImage(cam.imageUrl, cam.name);
                        results[cam.id] = {
                            category,
                            name: cam.name,
                            timestamp: Date.now()
                        };
                        classifications[cam.id] = results[cam.id];
                        console.log(`  -> ${category}`);
                    } catch (e) {
                        console.error(`  -> Error: ${e.message}`);
                        results[cam.id] = { category: 'ERROR', error: e.message };
                    }
                }
                
                // Save after batch
                saveClassifications();
                
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ results, total: Object.keys(results).length }));
            } catch (e) {
                res.statusCode = 500;
                res.end(JSON.stringify({ error: e.message }));
            }
        });
    }
    else if (url.pathname.startsWith('/proxy-image')) {
        // Proxy camera images
        const imageUrl = url.searchParams.get('url');
        if (!imageUrl) {
            res.statusCode = 400;
            res.end('Missing url parameter');
            return;
        }
        https.get(imageUrl, (imgRes) => {
            res.setHeader('Content-Type', imgRes.headers['content-type'] || 'image/jpeg');
            imgRes.pipe(res);
        }).on('error', (e) => {
            res.statusCode = 500;
            res.end('Image fetch failed');
        });
    }
    else {
        res.statusCode = 404;
        res.end('Not found');
    }
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
});
