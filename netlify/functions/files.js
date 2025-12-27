const { getStore } = require("@netlify/blobs");

exports.handler = async (event, context) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    if (event.httpMethod === 'POST') {
      const data = JSON.parse(event.body);
      
      if (!data.target_id || !data.filename || !data.data) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Missing required fields' })
        };
      }

      const store = getStore('files');
      const fileId = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const fileKey = `file:${data.target_id}:${fileId}`;
      
      const fileData = {
        id: fileId,
        target_id: data.target_id,
        filename: data.filename,
        data: data.data,
        size: Buffer.from(data.data, 'base64').length,
        uploaded_at: Date.now()
      };

      await store.set(fileKey, JSON.stringify(fileData));

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          file_id: fileId
        })
      };
    }
    
    if (event.httpMethod === 'GET') {
      const queryParams = new URLSearchParams(event.queryStringParameters || {});
      const targetId = queryParams.get('target_id');
      const fileId = queryParams.get('file_id');
      
      if (!targetId || !fileId) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Missing target_id or file_id' })
        };
      }

      const store = getStore('files');
      const fileKey = `file:${targetId}:${fileId}`;
      const fileData = await store.get(fileKey);
      
      if (!fileData) {
        return {
          statusCode: 404,
          headers,
          body: JSON.stringify({ error: 'File not found' })
        };
      }

      const file = JSON.parse(fileData);

      return {
        statusCode: 200,
        headers: {
          ...headers,
          'Content-Type': 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${file.filename}"`
        },
        body: file.data
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };

  } catch (error) {
    console.error('Files API error:', error);
    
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