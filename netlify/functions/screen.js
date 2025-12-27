const { getStore } = require("@netlify/blobs");

exports.handler = async (event, context) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const path = event.path;
    const targetId = path.split('/').pop();
    
    if (!targetId || targetId === 'screen') {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Missing target_id' })
      };
    }

    const store = getStore('remote_control');
    const now = Date.now();

    if (event.httpMethod === 'POST') {
      const data = JSON.parse(event.body);
      
      if (!data.screen) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Missing screen data' })
        };
      }

      const screenData = {
        screen: data.screen,
        quality: data.quality || 70,
        timestamp: now,
        size: data.screen.length,
        resolution: data.resolution || 'unknown'
      };

      await store.set(`screen:${targetId}:latest`, JSON.stringify(screenData));
      
      const targetData = await store.get(`target:${targetId}`);
      if (targetData) {
        const target = JSON.parse(targetData);
        target.screenshots_count = (target.screenshots_count || 0) + 1;
        target.last_seen = now;
        target.online = true;
        await store.set(`target:${targetId}`, JSON.stringify(target));
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          timestamp: now
        })
      };
    }

    if (event.httpMethod === 'GET') {
      const screenData = await store.get(`screen:${targetId}:latest`);
      
      if (!screenData) {
        return {
          statusCode: 404,
          headers,
          body: JSON.stringify({ error: 'No screen data available' })
        };
      }

      const screen = JSON.parse(screenData);
      const dataAge = now - screen.timestamp;
      
      if (dataAge > 30000) {
        await store.set(`screen:${targetId}:latest`, null);
        
        return {
          statusCode: 404,
          headers,
          body: JSON.stringify({ 
            error: 'Screen data expired'
          })
        };
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          screen: screen.screen,
          timestamp: screen.timestamp,
          quality: screen.quality,
          resolution: screen.resolution,
          age: dataAge
        })
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };

  } catch (error) {
    console.error('Screen API error:', error);
    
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