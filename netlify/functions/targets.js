const { getStore } = require("@netlify/blobs");

exports.handler = async (event, context) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };
  }

  try {
    const store = getStore('remote_control');
    const now = Date.now();
    
    const activeList = await store.get('active_targets');
    if (!activeList) {
      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ targets: [], stats: { total: 0, online: 0, offline: 0 } })
      };
    }

    const targetIds = JSON.parse(activeList);
    const targets = [];

    for (const targetId of targetIds) {
      const targetData = await store.get(`target:${targetId}`);
      
      if (targetData) {
        const target = JSON.parse(targetData);
        
        const timeSinceLastSeen = now - target.last_seen;
        target.online = timeSinceLastSeen < 120000;
        
        if (target.first_seen) {
          target.uptime = Math.floor((now - target.first_seen) / 1000);
        }
        
        delete target.token;
        targets.push(target);
      }
    }

    targets.sort((a, b) => b.last_seen - a.last_seen);

    const stats = {
      total: targets.length,
      online: targets.filter(t => t.online).length,
      offline: targets.filter(t => !t.online).length
    };

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ targets, stats, timestamp: now })
    };

  } catch (error) {
    console.error('Targets error:', error);
    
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