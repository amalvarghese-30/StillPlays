module.exports = {
  apps: [
    {
      name: 'stillworks-music',
      cwd: '/home/stillworks/apps/stillworks-music/server',
      script: 'dist/index.js',
      interpreter: '/home/stillworks/.nvm/versions/node/v24.23.0/bin/node',
      env: {
        NODE_ENV: 'production',
      },
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      watch: false,
      merge_logs: true,
      out_file: '/home/stillworks/.pm2/logs/stillworks-music-out.log',
      error_file: '/home/stillworks/.pm2/logs/stillworks-music-error.log',
    },
  ],
};
