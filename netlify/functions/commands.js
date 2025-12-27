const { getStore } = require("@netlify/blobs");
const crypto = require('crypto');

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
      
      if (!data.target_id || !data.command) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Missing target_id or command' })
        };
      }

      const store = getStore('remote_control');
      const targetId = data.target_id;
      const command = data.command;
      const now = Date.now();
      
      const commandId = crypto.randomBytes(16).toString('hex');
      
      const commandData = {
        id: commandId,
        target_id: targetId,
        type: command.type,
        data: command.data || {},
        status: 'pending',
        created_at: now,
        sent_at: null,
        executed_at: null
      };

      const commandKey = `command:${targetId}:${commandId}`;
      await store.set(commandKey, JSON.stringify(commandData));
      
      const queueKey = `queue:${targetId}`;
      let queue = await store.get(queueKey);
      
      if (!queue) {
        queue = [];
      } else {
        queue = JSON.parse(queue);
      }
      
      queue.push(commandId);
      await store.set(queueKey, JSON.stringify(queue));

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({
          success: true,
          command_id: commandId
        })
      };
    }
    
    if (event.httpMethod === 'GET') {
      const queryParams = new URLSearchParams(event.queryStringParameters || '');
      const targetId = queryParams.get('target_id');
      
      if (!targetId) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Missing target_id' })
        };
      }

      const store = getStore('remote_control');
      
      const queueKey = `queue:${targetId}`;
      const queueData = await store.get(queueKey);
      
      if (!queueData) {
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify([])
        };
      }

      const commandIds = JSON.parse(queueData);
      const commands = [];
      
      for (const commandId of commandIds) {
        const commandKey = `command:${targetId}:${commandId}`;
        const commandData = await store.get(commandKey);
        
        if (commandData) {
          const command = JSON.parse(commandData);
          commands.push(command);
        }
      }

      for (const command of commands) {
        if (command.status === 'pending') {
          command.status = 'sent';
          command.sent_at = Date.now();
          
          const commandKey = `command:${command.target_id}:${command.id}`;
          await store.set(commandKey, JSON.stringify(command));
        }
      }

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify(commands)
      };
    }
    
    if (event.httpMethod === 'DELETE') {
      const data = JSON.parse(event.body);
      
      if (!data.target_id || !data.command_id) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({ error: 'Missing target_id or command_id' })
        };
      }

      const store = getStore('remote_control');
      const { target_id, command_id } = data;
      
      const queueKey = `queue:${target_id}`;
      const queueData = await store.get(queueKey);
      
      if (queueData) {
        let queue = JSON.parse(queueData);
        queue = queue.filter(id => id !== command_id);
        await store.set(queueKey, JSON.stringify(queue));
      }
      
      const commandKey = `command:${target_id}:${command_id}`;
      await store.set(commandKey, null);

      return {
        statusCode: 200,
        headers,
        body: JSON.stringify({ success: true })
      };
    }

    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: 'Method not allowed' })
    };

  } catch (error) {
    console.error('Commands API error:', error);
    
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