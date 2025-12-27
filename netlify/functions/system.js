exports.handler = async (event, context) => {
  const path = event.path;
  
  // Определяем какой обработчик вызывать
  if (path.includes('/api/register')) {
    const register = require('./register');
    return register.handler(event, context);
  }
  
  if (path.includes('/api/targets')) {
    const targets = require('./targets');
    return targets.handler(event, context);
  }
  
  if (path.includes('/api/heartbeat/')) {
    const heartbeat = require('./heartbeat');
    return heartbeat.handler(event, context);
  }
  
  if (path.includes('/api/screen/')) {
    const screen = require('./screen');
    return screen.handler(event, context);
  }
  
  if (path.includes('/api/commands')) {
    const commands = require('./commands');
    return commands.handler(event, context);
  }
  
  if (path.includes('/api/files')) {
    const files = require('./files');
    return files.handler(event, context);
  }
  
  // Если путь не найден
  return {
    statusCode: 404,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    },
    body: JSON.stringify({ error: 'Endpoint not found' })
  };
};