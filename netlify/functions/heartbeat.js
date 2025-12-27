const { getStore } = require("@netlify/blobs");

exports.handler = async (event, context) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const path = event.path;
    const targetId = path.split('/').pop();
    
    if (!targetId || targetId === 'heartbeat') {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing target_id' })
      };
    }

    const data = JSON.parse(event.body || '{}');
    const store = getStore('remote_control');
    const now = Date.now();

    const targetData = await store.get(`target:${targetId}`);
    
    if (!targetData) {
      return {
        statusCode: 404,
        headers,
        body: JSON.stringify({ error: 'Target not found' })
      };
    }

    const target = JSON.parse(targetData);
    target.last_seen = now;
    target.online = true;
    
    if (data.performance) {
      target.cpu_usage = data.performance.cpu;
      target.memory_usage = data.performance.memory;
      target.disk_usage = data.performance.disk;
    }

    await store.set(`target:${targetId}`, JSON.stringify(target));

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        timestamp: now,
        next_heartbeat: now + 30000
      })
    };

  } catch (error) {
    console.error('Heartbeat error:', error);
    
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ 
        error: 'Internal server error',
        details: error.message 
      })
    };
  }
};